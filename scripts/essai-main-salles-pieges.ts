/**
 * Essai (30 novembre 2026) : le trou des pièges dans la bourse égale des salles misées de « La main de Gaulois ». Un paquet
 * chargé de pièges bon marché (les cartes de base `bonnet` et `bottes` en sont, à 0 point) bat le paquet de départ plus
 * souvent que la borne du pilote (55 fois sur 100). Cet essai cherche le paquet le plus fort permis, sous la règle d'aujourd'hui
 * et sous des règles candidates. Mêmes machines économes, mêmes graines et même manière que `essai-main-de-gaulois-salles.ts` :
 * les salles misées ne jouent pas le deck (ni doctrine, ni chef, ni fétiche, ni réserve), aucun familier. Rien n'est écrit.
 *
 * Résultats du 30 novembre 2026 (maquette « La bourse percée » ; le pilote a choisi le paquet tiré au sort, migration
 * 20261130009000) :
 * - `courbe` (N=600) : le départ ramené à 3, 7, 9, 14 pièges gagne 23,6, 51,3, 61,3, 82,2 ; la base seule 36,2.
 * - `nouveau` (N=300, 60 membres) : avec ses cartes de base et ses 10 boosters de départ, un nouveau membre fait en moyenne
 *   9,1 pièges et gagne 61,1 ; 41 sur 60 au-dessus de 55.
 * - `monter` (300 à 400 pas, N=300, puis 4 000 duels neufs) : le meilleur paquet trouvé gagne 99,3 aujourd'hui ; 99,3 si une
 *   carte de base vaut 1 point ; 98,9 avec une seule copie de base ; 99,3 et 97,0 si un piège vaut 1 ou 2 points de plus ;
 *   89,0 à 8 pièges au plus ; 84,8 à 7 (13 hauts) ; 76,6 et 77,9 avec 6 ou 5 cartes par emplacement au plus ; 82,6 à la
 *   forme exacte du départ (20 cartes, 4 par emplacement, 7 pièges) ; contre ce paquet pris pour départ, 83,7.
 * - `valider` : le départ contre lui-même 50,0 ; un paquet contre lui-même 48,6 et 50,4. Seul le même paquet des deux côtés
 *   tient sous 55.
 *
 * Usage : `npx tsx scripts/essai-main-salles-pieges.ts <partie> [options]` ; N duels par graine (env N). Parties : courbe,
 * nouveau [--regle --membres], monter [--regle --debut --contre --graine --pas], valider [--a --b --modeste], cartes [--a].
 */
import {
  avantLaPose, CARTE_DE_LA_MAIN, CARTES_DE_LA_MAIN, ECONOME, EMPLACEMENTS, PAQUET_DE_DEPART, PIEGE, SORTES_EN_BREF,
  cartesDuPaquet, choisir, debutDeManche, entier, hasardDe, nouveauDuel, paquetModeste, refusDuPaquet, resoudre,
} from "../supabase/functions/code-discord/duel/main/index.ts";
import type { CarteDeLaMain, Hasard } from "../supabase/functions/code-discord/duel/main/index.ts";
import { BOURSE_DE_SALLE, POINTS_DE_BOURSE } from "../src/lib/village/contrat-main-salles.ts";
import { readFileSync } from "node:fs";
import { graineEparpillee } from "./essai-main-de-gaulois.ts";

const C = (id: string): CarteDeLaMain => CARTE_DE_LA_MAIN.get(id)!;
const estPiege = (id: string): boolean => C(id).effet === PIEGE;

/** Une règle de salle misée : la bourse, les points d'une carte, et les plafonds candidats. */
export interface Regle {
  nom: string;
  bourse: number;
  points: (c: CarteDeLaMain) => number;
  /** Les pièges au plus (Infinity : aucun plafond). */
  pieges: number;
  /** Les copies d'une carte de base au plus. */
  copiesDeBase: number;
  /** Les cartes de base au plus, toutes copies comprises. */
  cartesDeBase: number;
  /** Les cartes d'un même emplacement au plus, et le nombre de cartes au plus du paquet (Infinity : aucun plafond). */
  parEmplacement?: number;
  taille?: number;
}
const pointsDuJour = (c: CarteDeLaMain): number => POINTS_DE_BOURSE[c.rar]!;
export const AUJOURDHUI: Regle = { nom: "aujourd'hui", bourse: BOURSE_DE_SALLE, points: pointsDuJour, pieges: Infinity, copiesDeBase: 3, cartesDeBase: Infinity };

export const pointsDe = (ids: readonly string[], r: Regle): number => ids.reduce((s, id) => s + r.points(C(id)), 0);
export const piegesDe = (ids: readonly string[]): number => ids.filter(estPiege).length;

export function refusSous(ids: readonly string[], r: Regle): string | null {
  const refus = refusDuPaquet(ids);
  if (refus) return refus;
  if (pointsDe(ids, r) > r.bourse) return "bourse";
  if (piegesDe(ids) > r.pieges) return "pièges";
  const base = ids.filter((id) => C(id).rar === 0);
  if (base.length > r.cartesDeBase) return "base";
  if (base.some((id) => base.filter((x) => x === id).length > r.copiesDeBase)) return "copies";
  if (r.taille !== undefined && ids.length > r.taille) return "taille";
  if (r.parEmplacement !== undefined && EMPLACEMENTS.some((_, s) => ids.filter((id) => C(id).slot === s).length > r.parEmplacement!)) return "emplacement";
  return null;
}

/** N duels entre deux paquets fixes, machines économes, côtés alternés, une graine neuve à chaque manche. */
export function serie(a: readonly string[], b: readonly string[], graine: number, n: number): number {
  const pa = cartesDuPaquet(a), pb = cartesDuPaquet(b);
  let gagne = 0;
  for (let g = 0; g < n; g++) {
    const [dx, dy] = g % 2 ? [pb, pa] : [pa, pb];
    const G = nouveauDuel({ paquets: [dx, dy], machines: [ECONOME, ECONOME], graine: graineEparpillee(graine * 7919 + g), familiers: [null, null] });
    while (!G.fini) {
      debutDeManche(G, graineEparpillee(graine * 104729 + g * 211 + G.num + 1));
      for (let ci = 0; ci < 2; ci++) avantLaPose(G, ci);
      resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
    }
    const r = G.fini.gagnant === -1 ? 0.5 : G.fini.gagnant === 0 ? 1 : 0;
    gagne += g % 2 ? 1 - r : r;
  }
  return (100 * gagne) / n;
}
/** N duels d'un paquet fixe contre le paquet modeste de la machine (tiré à chaque duel), comme `essai-main-de-gaulois-salles.ts`. */
export function serieModeste(a: readonly string[], graine: number, n: number): number {
  const pa = cartesDuPaquet(a);
  let gagne = 0;
  for (let g = 0; g < n; g++) {
    const pb = paquetModeste(hasardDe(graineEparpillee(graine * 100003 + g * 7 + 1)));
    const [dx, dy] = g % 2 ? [pb, pa] : [pa, pb];
    const G = nouveauDuel({ paquets: [dx, dy], machines: [ECONOME, ECONOME], graine: graineEparpillee(graine * 7919 + g), familiers: [null, null] });
    while (!G.fini) {
      debutDeManche(G, graineEparpillee(graine * 104729 + g * 211 + G.num + 1));
      for (let ci = 0; ci < 2; ci++) avantLaPose(G, ci);
      resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
    }
    const r = G.fini.gagnant === -1 ? 0.5 : G.fini.gagnant === 0 ? 1 : 0;
    gagne += g % 2 ? 1 - r : r;
  }
  return (100 * gagne) / n;
}
/** La moyenne sur plusieurs graines. */
export const mesure = (a: readonly string[], b: readonly string[], graines: readonly number[], n: number): number =>
  graines.reduce((s, g) => s + serie(a, b, g, n), 0) / graines.length;

const virgule = (x: number): string => x.toFixed(1).replace(".", ",");
export const decrire = (ids: readonly string[]): string => {
  const n = new Map<string, number>();
  for (const id of ids) n.set(id, (n.get(id) ?? 0) + 1);
  return [...n].sort((x, y) => C(x[0]).slot - C(y[0]).slot || C(x[0]).rar - C(y[0]).rar)
    .map(([id, k]) => `${id}${k > 1 ? "×" + k : ""}${estPiege(id) ? "(P:" + SORTES_EN_BREF[C(id).sorte] + ")" : ""}`).join(" ");
};
export const resume = (ids: readonly string[], r: Regle = AUJOURDHUI): string => {
  const slots = EMPLACEMENTS.map((_, s) => ids.filter((id) => C(id).slot === s).length).join("/");
  return `${ids.length} cartes, ${piegesDe(ids)} pièges, ${ids.filter((id) => C(id).rar === 0).length} de base, ${pointsDe(ids, r)} points, emplacements ${slots}`;
};

/* ---------- La recherche ---------- */

const BASE = CARTES_DE_LA_MAIN.filter((c) => c.rar === 0);
const PIEGES = CARTES_DE_LA_MAIN.filter((c) => c.effet === PIEGE);
/** Une carte au hasard pour la recherche : de base, un piège ou n'importe laquelle. */
function carteAuHasard(h: Hasard, slot = -1): CarteDeLaMain {
  if (slot >= 0) {
    const l = entier(h, 2) ? PIEGES.filter((c) => c.slot === slot) : CARTES_DE_LA_MAIN.filter((c) => c.slot === slot && (c.rar === 0 || entier(h, 3) === 0));
    return l[entier(h, l.length)]!;
  }
  const t = entier(h, 10);
  if (t < 4) return BASE[entier(h, BASE.length)]!;
  if (t < 7) return PIEGES[entier(h, PIEGES.length)]!;
  return CARTES_DE_LA_MAIN[entier(h, CARTES_DE_LA_MAIN.length)]!;
}
function voisin(ids: readonly string[], h: Hasard): string[] {
  const d = [...ids];
  const t = entier(h, 100);
  if (t < 12 && d.length < 30) d.push(carteAuHasard(h).id);
  else if (t < 24 && d.length > 20) d.splice(entier(h, d.length), 1);
  else if (t < 34) { // deux remplacements d'un coup
    d[entier(h, d.length)] = carteAuHasard(h).id;
    d[entier(h, d.length)] = carteAuHasard(h).id;
  } else if (t < 67) { // une carte du même emplacement
    const i = entier(h, d.length);
    d[i] = carteAuHasard(h, C(d[i]!).slot).id;
  } else d[entier(h, d.length)] = carteAuHasard(h).id;
  return d;
}

/**
 * La montée : à partir d'un paquet, on essaie des voisins permis par la règle ; un voisin est gardé s'il gagne plus (mêmes
 * graines de recherche pour tous). Puis le meilleur est remesuré sur des graines neuves, pour ne pas croire au hasard.
 */
export function monter(depart: readonly string[], r: Regle, o: { pas: number; n: number; graine: number; contre?: readonly string[] }): { ids: string[]; recherche: number } {
  const contre = o.contre ?? PAQUET_DE_DEPART;
  const h = hasardDe(graineEparpillee(o.graine * 31337 + 7));
  const G = [1, 2];
  let cur = [...depart];
  if (refusSous(cur, r)) throw new Error("départ refusé : " + refusSous(cur, r));
  let sc = mesure(cur, contre, G, o.n);
  for (let p = 0; p < o.pas; p++) {
    let v = voisin(cur, h);
    let essais = 0;
    while (refusSous(v, r) && essais++ < 200) v = voisin(cur, h);
    if (refusSous(v, r)) continue;
    const s = mesure(v, contre, G, o.n);
    if (s > sc) {
      cur = v; sc = s;
      console.error(`[${o.graine}] pas ${p} : ${virgule(sc)} — ${resume(cur, r)}`);
    }
  }
  return { ids: cur, recherche: sc };
}

/* ---------- Des paquets tout faits ---------- */

/** Le paquet de base seule : les 7 cartes de base, trois fois chacune sauf `sauf` (21 cartes, ou 20). */
export const BASE_SEULE: readonly string[] = BASE.flatMap((c) => [c.id, c.id, c.id]);

/**
 * Le paquet de départ amené à `k` pièges : pour en ajouter, la carte non piège la plus chère cède sa place à un piège de base
 * de son emplacement s'il en reste, sinon au piège commun de son emplacement le moins cher ; pour en retirer, le piège le plus
 * cher cède sa place à une carte de base de son emplacement qui n'est pas un piège.
 */
export function departAPieges(k: number): string[] {
  const ids = [...PAQUET_DE_DEPART];
  const n = (id: string): number => ids.filter((x) => x === id).length;
  let garde = 0;
  while (piegesDe(ids) !== k && garde++ < 40) {
    if (piegesDe(ids) < k) {
      let i = -1;
      ids.forEach((id, j) => { if (!estPiege(id) && (i < 0 || C(id).rar > C(ids[i]!).rar)) i = j; });
      const s = C(ids[i]!).slot;
      const b = BASE.find((c) => c.effet === PIEGE && n(c.id) < 3) ?? null;
      const commun = PIEGES.find((c) => c.rar === 1 && c.slot === s && !ids.includes(c.id)) ?? PIEGES.find((c) => c.rar === 1 && !ids.includes(c.id))!;
      ids[i] = (b ?? commun).id;
    } else {
      let i = -1;
      ids.forEach((id, j) => { if (estPiege(id) && (i < 0 || C(id).rar > C(ids[i]!).rar)) i = j; });
      const s = C(ids[i]!).slot;
      const b = BASE.filter((c) => c.effet !== PIEGE && n(c.id) < 3);
      ids[i] = (b.find((c) => c.slot === s) ?? b[0]!).id;
    }
  }
  return ids;
}

/* ---------- Un nouveau membre ---------- */

/**
 * Les cartes d'un nouveau membre : ses dix boosters de départ (la pochette surprise : 49,8 commun, 30 peu commun, 13 épique,
 * 5 mystique, 2 légendaire, 0,2 divin ; un objet de la rareté à chances égales, ici parmi les cartes du duel de cette rareté).
 */
export function boostersDeDepart(h: Hasard, nombre = 10): string[] {
  const chances: [number, number][] = [[1, 498], [2, 300], [3, 130], [4, 50], [5, 20], [7, 2]];
  const recus = new Set<string>();
  for (let k = 0; k < nombre; k++) {
    let t = entier(h, 1000), rar = 1;
    for (const [r, c] of chances) { if (t < c) { rar = r; break; } t -= c; }
    const l = CARTES_DE_LA_MAIN.filter((c) => c.rar === rar);
    recus.add(l[entier(h, l.length)]!.id);
  }
  return [...recus];
}
/**
 * Le paquet le plus chargé de pièges que ce membre peut faire sous la règle : les pièges de base, puis ses pièges les moins
 * chers tant qu'ils tiennent, puis ses autres cartes les plus rares qui tiennent encore, puis des cartes de base, 20 cartes.
 */
export function paquetDePieges(possede: readonly string[], r: Regle, maxPieges = Infinity): string[] {
  const ids: string[] = [];
  const ajoute = (id: string): boolean => (ids.length < 20 && piegesDe([...ids, id]) <= Math.min(r.pieges, maxPieges) && pointsDe([...ids, id], r) <= r.bourse
    && (C(id).rar > 0 ? !ids.includes(id) : ids.filter((x) => x === id).length < r.copiesDeBase) && ids.filter((x) => C(x).rar === 0).length + (C(id).rar === 0 ? 1 : 0) <= r.cartesDeBase
    ? (ids.push(id), true) : false);
  for (const b of BASE.filter((c) => c.effet === PIEGE)) for (let k = 0; k < 3; k++) ajoute(b.id);
  for (const id of possede.filter(estPiege).sort((x, y) => r.points(C(x)) - r.points(C(y)))) ajoute(id);
  for (const id of possede.filter((x) => !estPiege(x)).sort((x, y) => C(y).rar - C(x).rar)) ajoute(id);
  for (let k = 0; k < 3; k++) for (const b of BASE.filter((c) => c.effet !== PIEGE)) ajoute(b.id);
  if (ids.length < 20 || refusSous(ids, r)) throw new Error("paquet impossible : " + resume(ids, r));
  return ids;
}

/* ---------- Les règles candidates ---------- */

export const REGLES: Record<string, Regle> = {
  aujourdhui: AUJOURDHUI,
  "pieges-7": { ...AUJOURDHUI, nom: "7 pièges au plus", pieges: 7 },
  "pieges-8": { ...AUJOURDHUI, nom: "8 pièges au plus", pieges: 8 },
  "pieges-6": { ...AUJOURDHUI, nom: "6 pièges au plus", pieges: 6 },
  "base-1copie": { ...AUJOURDHUI, nom: "une carte de base une fois", copiesDeBase: 1 },
  "base-1pt": { ...AUJOURDHUI, nom: "une carte de base vaut 1 point (bourse 29)", bourse: 29, points: (c) => (c.rar === 0 ? 1 : pointsDuJour(c)) },
  "forme-depart": { ...AUJOURDHUI, nom: "20 cartes, 4 par emplacement, 7 pièges au plus", pieges: 7, parEmplacement: 4, taille: 20 },
  "forme-4": { ...AUJOURDHUI, nom: "20 cartes, 4 par emplacement", parEmplacement: 4, taille: 20 },
  "emp5-p7": { ...AUJOURDHUI, nom: "5 par emplacement au plus, 7 pièges au plus", pieges: 7, parEmplacement: 5 },
  "emp6-p7": { ...AUJOURDHUI, nom: "6 par emplacement au plus, 7 pièges au plus", pieges: 7, parEmplacement: 6 },
  "piege-plus1": { ...AUJOURDHUI, nom: "un piège vaut 1 point de plus (bourse 35)", bourse: 35, points: (c) => pointsDuJour(c) + (c.effet === PIEGE ? 1 : 0) },
  "piege-plus2": { ...AUJOURDHUI, nom: "un piège vaut 2 points de plus (bourse 42)", bourse: 42, points: (c) => pointsDuJour(c) + (c.effet === PIEGE ? 2 : 0) },
};

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/essai-main-salles-pieges.ts")) {
  const n = Number(process.env.N ?? 600);
  const partie = process.argv[2] ?? "courbe";
  const arg = (nom: string, defaut: string): string => process.argv.find((a) => a.startsWith(`--${nom}=`))?.slice(nom.length + 3) ?? defaut;
  if (partie === "courbe") {
    // Le paquet de départ, de moins en plus de pièges : la densité seule.
    for (let k = 3; k <= 14; k++) {
      const d = departAPieges(k);
      console.log(`départ à ${k} pièges (${resume(d)}) : ${virgule(mesure(d, PAQUET_DE_DEPART, [1, 2], n))}`);
    }
    console.log(`base seule (${resume(BASE_SEULE)}) : ${virgule(mesure(BASE_SEULE, PAQUET_DE_DEPART, [1, 2], n))}`);
  }
  if (partie === "valider") {
    // Un paquet (fichier JSON) contre un autre, sur des graines neuves : 4 graines de N duels.
    const lu = (f: string): string[] => (f === "depart" ? [...PAQUET_DE_DEPART] : (JSON.parse(readFileSync(f, "utf8")) as string[]));
    const a = lu(arg("a", "depart")), b = lu(arg("b", "depart"));
    console.log(`${arg("a", "depart")} (${resume(a)}) contre ${arg("b", "depart")} : ${virgule(mesure(a, b, [21, 22, 23, 24], n))}`);
    if (arg("modeste", "")) console.log(`${arg("a", "depart")} contre le paquet modeste de la machine : ${virgule([21, 22, 23, 24].reduce((x, g) => x + serieModeste(a, g, n), 0) / 4)}`);
  }
  if (partie === "cartes") {
    // Les cartes d'un paquet (fichier JSON), rangées par emplacement, chaque piège marqué : pour la maquette.
    const ids = JSON.parse(readFileSync(arg("a", ""), "utf8")) as string[];
    const tri = [...ids].sort((x, y) => C(x).slot - C(y).slot || C(x).rar - C(y).rar || x.localeCompare(y));
    console.log(JSON.stringify({ resume: resume(ids), cartes: tri.map((id) => ({ id, piege: estPiege(id) ? SORTES_EN_BREF[C(id).sorte] : null })) }));
  }
  if (partie === "nouveau") {
    // Ce qu'un nouveau membre peut faire avec ses cartes de base et ses dix boosters de départ.
    const r = REGLES[arg("regle", "aujourdhui")]!;
    const membres = Number(arg("membres", "60"));
    const pieges: number[] = [], gains: number[] = [];
    for (let m = 0; m < membres; m++) {
      const possede = boostersDeDepart(hasardDe(graineEparpillee(900001 + m)));
      const d = paquetDePieges(possede, r);
      pieges.push(piegesDe(d));
      gains.push(mesure(d, PAQUET_DE_DEPART, [1, 2], n));
    }
    const moy = (l: number[]): number => l.reduce((s, x) => s + x, 0) / l.length;
    const parPieges = new Map<number, number[]>();
    pieges.forEach((p, i) => parPieges.set(p, [...(parPieges.get(p) ?? []), gains[i]!]));
    console.log(`${r.nom} : ${membres} nouveaux membres, ${virgule(moy(pieges))} pièges en moyenne, gagnent ${virgule(moy(gains))} ; au-dessus de 55 : ${gains.filter((g) => g > 55).length}`);
    for (const [p, l] of [...parPieges].sort((x, y) => x[0] - y[0])) console.log(`  ${p} pièges : ${l.length} membres, ${virgule(moy(l))}`);
  }
  if (partie === "monter") {
    const r = REGLES[arg("regle", "aujourdhui")]!;
    const debut = arg("debut", "depart");
    const lu = (f: string): string[] => JSON.parse(readFileSync(f, "utf8")) as string[];
    const deb = debut === "base" ? [...BASE_SEULE] : debut.startsWith("pieges") ? departAPieges(Number(debut.slice(6))) : debut.endsWith(".json") ? lu(debut) : [...PAQUET_DE_DEPART];
    const contre = arg("contre", "") ? lu(arg("contre", "")) : PAQUET_DE_DEPART;
    const res = monter(deb, r, { pas: Number(arg("pas", "300")), n, graine: Number(arg("graine", "1")), contre });
    const valide = mesure(res.ids, contre, [11, 12, 13, 14], 1000);
    console.log(JSON.stringify({ regle: r.nom, debut, contre: arg("contre", "départ"), graine: Number(arg("graine", "1")), recherche: res.recherche, valide, resume: resume(res.ids, r), paquet: res.ids }));
    console.log(`# ${decrire(res.ids)}`);
  }
}
