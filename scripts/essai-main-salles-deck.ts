/**
 * L'essai du deck de la version 3 dans les salles misées de « La main de Gaulois » (30 novembre 2026, maquette validée par
 * le pilote) : ce que la bourse égale doit compter de la doctrine, du chef, de la fétiche et de la réserve. Mêmes machines,
 * mêmes graines et même manière que `essai-main-de-gaulois-salles.ts`. Rien n'est écrit.
 *
 * Parties (N=600 par graine, deux graines, contre le paquet de départ joué avec Pirate et Contre-espion sauf mention) :
 * - `gratuit` : chaque doctrine et chaque chef contre le paquet de départ sans deck (Pirate 58,6 ; Contre-espion 56,6 ;
 *   Armure de bronze 62,1 ; une ligne sans effet, l'espion pour la machine, 51,3 : le bruit) ;
 * - `gratuit2`, `chefs` : les decks gratuits et les chefs des Gaulois uniques contre Pirate et Contre-espion (Armure de bronze
 *   56,5 ; Mue et Régénération 55,0 ; les autres 53,3 au plus ; le départ sans deck 36,9 contre lui) ;
 * - `riche`, `courbe` : la réserve et la fétiche, comptées ou non (une légendaire en réserve 57,6 avec le paquet entier, 59,3
 *   comptée dans les 28 points ; une mystique n'ajoute rien ; la fétiche non plus) ;
 * - `proposition` : la règle retenue (`deckEnSalleMisee`), pire cas 50,3 ;
 * - `trou` : un paquet de 5 points chargé de pièges de base gagne 61,2 contre le paquet de départ, même sans deck.
 *
 * Usage : `npx tsx scripts/essai-main-salles-deck.ts [partie]` (N=600 par graine ; `N=200` pour un essai rapide).
 */
import {
  avantLaPose, CARTE_DE_LA_MAIN, CARTES_DE_LA_MAIN, CHEFS, DOCTRINES, ECONOME, NOMS_DES_CHEFS, NOMS_DES_DOCTRINES, PAQUET_DE_DEPART,
  PIEGE, RARES_MAX, carteDeLaMain, cartesDuPaquet, choisir, debutDeManche, entier, hasardDe, melanger, nouveauDuel, refusDuDeck,
  refusDuPaquet, resoudre,
} from "../supabase/functions/code-discord/duel/main/index.ts";
import type { CarteDeLaMain, Hasard } from "../supabase/functions/code-discord/duel/main/index.ts";
import { POINTS_DE_BOURSE } from "../src/lib/village/contrat-main-salles.ts";
import { graineEparpillee } from "./essai-main-de-gaulois.ts";

type Deck = { ids: string[]; fetiche: string | null; reserve: string[] };
type Cote = { deck: (h: Hasard) => Deck; doctrine: number; chef: number };

const BASE = CARTES_DE_LA_MAIN.filter((c) => c.rar === 0);
const pts = (id: string): number => POINTS_DE_BOURSE[CARTE_DE_LA_MAIN.get(id)!.rar]!;
const nombre = (l: readonly CarteDeLaMain[], f: (c: CarteDeLaMain) => boolean): number => l.filter(f).length;

/** Les points d'un deck selon une règle : le paquet, la réserve (toutes ses cartes, ou sa plus chère), la fétiche (l'écart à la rareté d'au-dessus, ou rien). */
export type Regle = { reserve: "toutes" | "plus-chere"; fetiche: "ecart" | "libre" };
export function pointsDuDeck(d: Deck, r: Regle): number {
  let n = d.ids.reduce((s, id) => s + pts(id), 0);
  const res = d.reserve.map(pts);
  n += r.reserve === "toutes" ? res.reduce((s, x) => s + x, 0) : Math.max(0, ...res);
  if (d.fetiche && r.fetiche === "ecart") {
    const rar = CARTE_DE_LA_MAIN.get(d.fetiche)!.rar;
    n += POINTS_DE_BOURSE[Math.min(7, rar + 1)]! - POINTS_DE_BOURSE[rar]!;
  }
  return n;
}

/** Le paquet le plus rare dans `budget` points, avec `rares` cartes légendaires (ou plus) au plus : comme `paquetDansLaBourse`. */
function paquetRare(h: Hasard, budget: number, rares: number): CarteDeLaMain[] {
  const res: CarteDeLaMain[] = [];
  let reste = budget;
  const lr = [0, 1, 2, 3, 4].map((s) => melanger(CARTES_DE_LA_MAIN.filter((c) => c.slot === s && c.rare).slice(), h));
  for (const s of melanger([0, 1, 2, 3, 4], h).slice(0, rares)) {
    const c = lr[s]!.pop()!;
    if (POINTS_DE_BOURSE[c.rar]! <= reste) { res.push(c); reste -= POINTS_DE_BOURSE[c.rar]!; }
  }
  const hauts = [0, 1, 2, 3, 4].map((s) => melanger(CARTES_DE_LA_MAIN.filter((c) => c.slot === s && (c.rar === 3 || c.rar === 4)).slice(), h));
  for (let tour = 0; tour < 4; tour++) {
    for (const s of melanger([0, 1, 2, 3, 4], h)) {
      if (nombre(res, (c) => c.slot === s) >= 4) continue;
      const c = hauts[s]!.pop();
      if (c && POINTS_DE_BOURSE[c.rar]! <= reste) { res.push(c); reste -= POINTS_DE_BOURSE[c.rar]!; continue; }
      const b = BASE.filter((x) => x.slot === s && nombre(res, (y) => y.id === x.id) < 3);
      if (b.length) res.push(b[entier(h, b.length)]!);
    }
  }
  while (res.length < 20) {
    const b = BASE.filter((x) => nombre(res, (y) => y.id === x.id) < 3);
    res.push(b[entier(h, b.length)]!);
  }
  return res;
}

/**
 * Un deck riche dans la bourse : `reserveRares` légendaires (ou plus) dans la réserve, puis des mystiques et des épiques
 * (jamais un piège : la machine n'en fait pas entrer), la fétiche sur la carte qui y gagne le plus, le paquet le plus rare
 * dans ce qui reste.
 */
export function deckRiche(o: { bourse: number; regle: Regle; reserveRares: number; reserveHautes: number; fetiche: boolean }) {
  return (h: Hasard): Deck => {
    const reserve: string[] = [];
    let reste = o.bourse;
    const nonPiege = (c: CarteDeLaMain): boolean => c.effet !== PIEGE;
    const rares = melanger(CARTES_DE_LA_MAIN.filter((c) => c.rare && nonPiege(c)).slice(), h);
    for (let k = 0; k < o.reserveRares && rares.length; k++) reserve.push(rares.pop()!.id);
    const hautes = melanger(CARTES_DE_LA_MAIN.filter((c) => c.rar === 4 && nonPiege(c)).slice(), h);
    for (let k = 0; k < o.reserveHautes && hautes.length; k++) reserve.push(hautes.pop()!.id);
    const coutReserve = pointsDuDeck({ ids: [], fetiche: null, reserve }, o.regle);
    reste -= coutReserve;
    // la fétiche : on garde de quoi la payer (au plus l'écart mystique-légendaire)
    const pourFetiche = o.fetiche && o.regle.fetiche === "ecart" ? POINTS_DE_BOURSE[5]! - POINTS_DE_BOURSE[4]! : 0;
    let paquet: CarteDeLaMain[] = [];
    for (let essai = 0; essai < 50; essai++) {
      paquet = paquetRare(h, Math.max(0, reste - pourFetiche), Math.max(0, RARES_MAX - o.reserveRares));
      if (!paquet.some((c) => reserve.includes(c.id))) break;
    }
    const ids = paquet.map((c) => c.id);
    let fetiche: string | null = null;
    if (o.fetiche) {
      let mieux = -1;
      for (const c of paquet) {
        if (c.effet === PIEGE) continue;
        const d = { ids, fetiche: c.id, reserve };
        if (pointsDuDeck(d, o.regle) <= o.bourse && c.rar > mieux) { mieux = c.rar; fetiche = c.id; }
      }
    }
    const d = { ids, fetiche, reserve };
    const refus = refusDuPaquet(ids) ?? refusDuDeck(ids, { doctrine: 0, chef: 0, fetiche, reserve });
    if (refus || pointsDuDeck(d, o.regle) > o.bourse) throw new Error(`deck hors des règles : ${refus ?? pointsDuDeck(d, o.regle)}`);
    return d;
  };
}

/**
 * Le paquet de départ allégé à `budget` points : ses cartes les plus chères remplacées par des cartes de base du même
 * emplacement (un piège par un piège quand il y en a), puis la réserve et la fétiche données.
 */
export function departAllege(o: { budget: number; reserve: (h: Hasard, paquet: readonly string[]) => string[]; fetiche: boolean; regle: Regle; bourse: number }) {
  return (h: Hasard): Deck => {
    const ids = [...PAQUET_DE_DEPART];
    const total = (): number => ids.reduce((s, id) => s + pts(id), 0);
    while (total() > o.budget) {
      let i = 0;
      ids.forEach((id, j) => { if (pts(id) > pts(ids[i]!)) i = j; });
      const c = CARTE_DE_LA_MAIN.get(ids[i]!)!;
      const libresPartout = BASE.filter((b) => ids.filter((x) => x === b.id).length < 3);
      const libres = libresPartout.filter((b) => b.slot === c.slot);
      const memes = libres.filter((b) => (b.effet === PIEGE) === (c.effet === PIEGE));
      const l = memes.length ? memes : libres.length ? libres : libresPartout;
      ids[i] = l[entier(h, l.length)]!.id;
    }
    const reserve = o.reserve(h, ids);
    let fetiche: string | null = null;
    if (o.fetiche) {
      let mieux = -1;
      for (const id of ids) {
        const c = CARTE_DE_LA_MAIN.get(id)!;
        if (c.effet === PIEGE) continue;
        if (pointsDuDeck({ ids, fetiche: id, reserve }, o.regle) <= o.bourse && c.rar > mieux) { mieux = c.rar; fetiche = id; }
      }
    }
    const d = { ids, fetiche, reserve };
    const refus = refusDuPaquet(ids) ?? refusDuDeck(ids, { doctrine: 0, chef: 0, fetiche, reserve });
    if (refus || pointsDuDeck(d, o.regle) > o.bourse) throw new Error(`deck allégé hors des règles : ${refus ?? pointsDuDeck(d, o.regle)}`);
    return d;
  };
}
/** Une réserve : `rares` légendaires ou plus, puis `hautes` mystiques, jamais un piège ni une carte du paquet. */
export const reserveDe = (rares: number, hautes: number) => (h: Hasard, paquet: readonly string[]): string[] => {
  const ok = (c: CarteDeLaMain): boolean => c.effet !== PIEGE && !paquet.includes(c.id);
  const r = melanger(CARTES_DE_LA_MAIN.filter((c) => c.rare && ok(c)).slice(), h).slice(0, rares);
  const m = melanger(CARTES_DE_LA_MAIN.filter((c) => c.rar === 4 && ok(c)).slice(), h).slice(0, hautes);
  return [...r, ...m].map((c) => c.id);
};

/** Le paquet de départ, avec ou sans fétiche (sa meilleure carte qui n'est pas un piège). */
export const depart = (fetiche = false) => (): Deck => {
  const cs = cartesDuPaquet(PAQUET_DE_DEPART);
  let f: string | null = null;
  if (fetiche) for (const c of cs) if (c.effet !== PIEGE && (!f || c.rar > CARTE_DE_LA_MAIN.get(f)!.rar)) f = c.id;
  return { ids: [...PAQUET_DE_DEPART], fetiche: f, reserve: [] };
};

function serie(a: Cote, b: Cote, graine: number, n: number): { gagne: number; manches: number } {
  let gagne = 0, manches = 0;
  for (let g = 0; g < n; g++) {
    const rp = hasardDe(graineEparpillee(graine * 100003 + g * 7 + 1));
    const da = a.deck(rp), db = b.deck(rp);
    const [x, y] = g % 2 ? [b, a] : [a, b];
    const [dx, dy] = g % 2 ? [db, da] : [da, db];
    const G = nouveauDuel({
      paquets: [cartesDuPaquet(dx.ids, dx.fetiche), cartesDuPaquet(dy.ids, dy.fetiche)],
      machines: [ECONOME, ECONOME],
      graine: graineEparpillee(graine * 7919 + g),
      familiers: [null, null],
      doctrines: [x.doctrine, y.doctrine],
      chefs: [x.chef, y.chef],
      reserves: [dx.reserve.map((id) => carteDeLaMain(id)), dy.reserve.map((id) => carteDeLaMain(id))],
    });
    while (!G.fini) {
      debutDeManche(G, graineEparpillee(graine * 104729 + g * 211 + G.num + 1));
      for (let ci = 0; ci < 2; ci++) avantLaPose(G, ci);
      resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
    }
    const r = G.fini.gagnant === -1 ? 0.5 : G.fini.gagnant === 0 ? 1 : 0;
    gagne += g % 2 ? 1 - r : r;
    manches += G.fini.manches;
  }
  return { gagne: (100 * gagne) / n, manches: manches / n };
}

const virgule = (x: number): string => x.toFixed(1).replace(".", ",");
export function ligne(nom: string, a: Cote, b: Cote, n: number): number {
  const r1 = serie(a, b, 1, n), r2 = serie(a, b, 2, n);
  const m = (r1.gagne + r2.gagne) / 2;
  console.log(`${nom} : ${virgule(r1.gagne)} et ${virgule(r2.gagne)} (moyenne ${virgule(m)}) ; ${virgule((r1.manches + r2.manches) / 2)} manches`);
  return m;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/essai-main-salles-deck.ts")) {
  const n = Number(process.env.N ?? 600);
  const partie = process.argv[2] ?? "gratuit";
  const nu: Cote = { deck: depart(), doctrine: 0, chef: 0 };
  if (partie === "gratuit") {
    for (let d = 1; d < DOCTRINES.length; d++) ligne(`départ + doctrine ${NOMS_DES_DOCTRINES[d]} contre départ nu`, { deck: depart(), doctrine: d, chef: 0 }, nu, n);
    for (let k = 1; k < CHEFS.length; k++) ligne(`départ + chef ${NOMS_DES_CHEFS[k]} contre départ nu`, { deck: depart(), doctrine: 0, chef: k }, nu, n);
    ligne("départ + fétiche contre départ nu", { deck: depart(true), doctrine: 0, chef: 0 }, nu, n);
  }
  const PIRATE = 1, BOMBARDIER = 3, BATISSEUR = 2, CONTRE_ESPION = 3, AUTOMATE = 13, MAGMA = 7, AXOLOTL = 6, LEZARD = 4;
  const gratuit: Cote = { deck: depart(), doctrine: PIRATE, chef: CONTRE_ESPION };
  if (partie === "gratuit2") {
    ligne("départ + Pirate + Contre-espion contre départ nu", gratuit, nu, n);
    for (const d of [PIRATE, BOMBARDIER, BATISSEUR]) for (const k of [CONTRE_ESPION, 9, 10]) {
      if (d === PIRATE && k === CONTRE_ESPION) continue;
      ligne(`départ + ${NOMS_DES_DOCTRINES[d]} + ${NOMS_DES_CHEFS[k]} contre départ + Pirate + Contre-espion`, { deck: depart(), doctrine: d, chef: k }, gratuit, n);
    }
  }
  if (partie === "chefs") {
    for (const k of [AUTOMATE, MAGMA, AXOLOTL, LEZARD, 5, 10, 14, 12])
      ligne(`départ + Pirate + ${NOMS_DES_CHEFS[k]} contre départ + Pirate + Contre-espion`, { deck: depart(), doctrine: PIRATE, chef: k }, gratuit, n);
  }
  if (partie === "riche") {
    const A: Regle = { reserve: "toutes", fetiche: "ecart" };
    const B: Regle = { reserve: "plus-chere", fetiche: "libre" };
    const sans: Regle = { reserve: "plus-chere", fetiche: "libre" };
    for (const [nom, regle] of [["A (tout compte)", A], ["B (réserve : sa plus chère, fétiche libre)", B]] as const) {
      console.log(`--- règle ${nom}, bourse 28`);
      const essais: [string, (h: Hasard) => Deck][] = [
        ["départ + fétiche", depart(true)],
        ["paquet rare 28", deckRiche({ bourse: 28, regle, reserveRares: 0, reserveHautes: 0, fetiche: true })],
        ["départ allégé + 1 légendaire en réserve", departAllege({ budget: 28 - 13, reserve: reserveDe(1, 0), fetiche: true, regle, bourse: 28 })],
        ["départ allégé + 1 légendaire + 2 mystiques", departAllege({ budget: regle === A ? 28 - 26 : 28 - 13, reserve: reserveDe(1, 2), fetiche: true, regle, bourse: 28 })],
        ["départ allégé + 3 légendaires", departAllege({ budget: regle === A ? 0 : 28 - 14, reserve: reserveDe(regle === A ? 2 : 3, 0), fetiche: true, regle, bourse: 28 })],
        ["départ allégé + 3 mystiques", departAllege({ budget: regle === A ? 28 - 18 : 28 - 6, reserve: reserveDe(0, 3), fetiche: true, regle, bourse: 28 })],
      ];
      for (const [quoi, deck] of essais) {
        for (const k of [CONTRE_ESPION, AUTOMATE]) ligne(`${quoi} + Pirate + ${NOMS_DES_CHEFS[k]} contre départ + Pirate + Contre-espion`, { deck, doctrine: PIRATE, chef: k }, gratuit, n);
      }
    }
    void sans;
  }
  if (partie === "proposition") {
    // La règle proposée : la réserve de la base au mystique, comptée dans les 28 points avec le paquet ; la fétiche et la
    // doctrine libres ; seulement les trois chefs de tout Gaulois. Un paquet sans deck réglé joue Pirate et Contre-espion.
    const P: Regle = { reserve: "toutes", fetiche: "libre" };
    const sansFetiche = deckRiche({ bourse: 28, regle: P, reserveRares: 0, reserveHautes: 0, fetiche: false });
    const avecFetiche = deckRiche({ bourse: 28, regle: P, reserveRares: 0, reserveHautes: 0, fetiche: true });
    ligne("paquet rare 28 sans fétiche, Pirate + Contre-espion", { deck: sansFetiche, doctrine: PIRATE, chef: CONTRE_ESPION }, gratuit, n);
    ligne("paquet rare 28 avec fétiche, Pirate + Contre-espion", { deck: avecFetiche, doctrine: PIRATE, chef: CONTRE_ESPION }, gratuit, n);
    const pire: [string, (h: Hasard) => Deck][] = [
      ["départ + fétiche", depart(true)],
      ["départ allégé à 22 + 1 mystique en réserve + fétiche", departAllege({ budget: 22, reserve: reserveDe(0, 1), fetiche: true, regle: P, bourse: 28 })],
      ["départ allégé à 16 + 2 mystiques en réserve + fétiche", departAllege({ budget: 16, reserve: reserveDe(0, 2), fetiche: true, regle: P, bourse: 28 })],
      ["départ allégé à 10 + 3 mystiques en réserve + fétiche", departAllege({ budget: 10, reserve: reserveDe(0, 3), fetiche: true, regle: P, bourse: 28 })],
    ];
    for (const [quoi, deck] of pire) {
      for (const [d, k] of [[PIRATE, CONTRE_ESPION], [BOMBARDIER, CONTRE_ESPION], [PIRATE, 1]] as const)
        ligne(`${quoi}, ${NOMS_DES_DOCTRINES[d]} + ${NOMS_DES_CHEFS[k]} contre départ + Pirate + Contre-espion`, { deck, doctrine: d, chef: k }, gratuit, n);
    }
  }
  if (partie === "trou") {
    const A: Regle = { reserve: "toutes", fetiche: "ecart" };
    for (const b of [12, 8, 5, 3])
      ligne(`sans deck : départ allégé à ${b} contre départ nu`, { deck: departAllege({ budget: b, reserve: () => [], fetiche: false, regle: A, bourse: 99 }), doctrine: 0, chef: 0 }, nu, n);
    const h = hasardDe(5);
    console.log(departAllege({ budget: 5, reserve: () => [], fetiche: false, regle: A, bourse: 99 })(h).ids.join(" "));
  }
  if (partie === "courbe") {
    const A: Regle = { reserve: "toutes", fetiche: "ecart" };
    for (const b of [28, 20, 15, 10, 5, 0]) {
      ligne(`départ allégé à ${b} sans réserve + Pirate + Contre-espion`, { deck: departAllege({ budget: b, reserve: () => [], fetiche: false, regle: A, bourse: 99 }), doctrine: PIRATE, chef: CONTRE_ESPION }, gratuit, n);
      ligne(`départ allégé à ${b} + 1 légendaire en réserve + Pirate + Contre-espion`, { deck: departAllege({ budget: b, reserve: reserveDe(1, 0), fetiche: false, regle: A, bourse: 99 }), doctrine: PIRATE, chef: CONTRE_ESPION }, gratuit, n);
      ligne(`départ allégé à ${b} + 1 mystique en réserve + Pirate + Contre-espion`, { deck: departAllege({ budget: b, reserve: reserveDe(0, 1), fetiche: false, regle: A, bourse: 99 }), doctrine: PIRATE, chef: CONTRE_ESPION }, gratuit, n);
    }
  }
}
