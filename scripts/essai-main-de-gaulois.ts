/**
 * L'essai d'équilibre de « La main de Gaulois », refait avec le moteur entier du site (`duel/main/`) : celui de la maquette
 * v21 (`essai-v21.mts`, 28 novembre 2026), mêmes lignes, mêmes paquets, avec le hasard de Park et Miller. Paquets de 20
 * cartes tirés au hasard, deux graines de 1 000 duels par ligne, les côtés alternent ; tous jettent prudemment.
 *
 * Bornes voulues par le pilote : riche et familier légendaire contre modeste et familier commun ou peu commun, 60 sur 100
 * au plus ; économe contre gloutonne vers 65 ; des duels de 10 à 12 manches.
 *
 * Usage : `npx tsx scripts/essai-main-de-gaulois.ts` (N=1000 par graine ; `N=200` pour un essai rapide). Rien n'est écrit.
 */
import {
  CARTES_DE_LA_MAIN, ECONOME, FAMILLES_DE_FAMILIERS, GLOUTON, HASARD, choisir, choisirDefausse, debutDeManche, defausser, entier,
  hasardDe, melanger, nouveauDuel, paquetModeste, resoudre,
} from "../supabase/functions/code-discord/duel/main/index.ts";
import type { CarteDeLaMain, Hasard } from "../supabase/functions/code-discord/duel/main/index.ts";

const RICHE: readonly (readonly CarteDeLaMain[])[] = [0, 1, 2, 3, 4].map((s) => CARTES_DE_LA_MAIN.filter((c) => c.slot === s && (c.rar === 3 || c.rar === 4)));
const RARES: readonly (readonly CarteDeLaMain[])[] = [0, 1, 2, 3, 4].map((s) => CARTES_DE_LA_MAIN.filter((c) => c.slot === s && c.rare));

/**
 * Un paquet riche, comme celui de la maquette : 3 cartes légendaires, de saison ou divines sur 3 emplacements tirés au
 * hasard, puis des épiques et des mystiques jusqu'à 4 par emplacement.
 */
export function paquetRiche(h: Hasard): CarteDeLaMain[] {
  const slots = melanger([0, 1, 2, 3, 4], h).slice(0, 3);
  const res = slots.map((s) => RARES[s]![entier(h, RARES[s]!.length)]!);
  const dispo = RICHE.map((r) => melanger(r.slice(), h));
  for (let s = 0; s < 5; s++) while (res.filter((c) => c.slot === s).length < 4) res.push(dispo[s]!.pop()!);
  return res;
}

/**
 * Une graine éparpillée : deux graines voisines de Park et Miller donnent des premiers tirages presque égaux (leur écart
 * n'est multiplié que par 48 271) ; le serveur tire les siennes au hasard, l'essai les éparpille.
 */
export const graineEparpillee = (x: number): number => 1 + ((x * 2654435761) % 2147483646);

type Cote = { machine: number; riche?: boolean; familier?: [number, number] | "modeste" };

function serie(a: Cote, b: Cote, graine: number, n: number): { gagne: number; manches: number } {
  let gagne = 0, manches = 0;
  for (let g = 0; g < n; g++) {
    const rp = hasardDe(graineEparpillee(graine * 100003 + g * 7 + 1));
    const [x, y] = g % 2 ? [b, a] : [a, b];
    const d0 = x.riche ? paquetRiche(rp) : paquetModeste(rp), d1 = y.riche ? paquetRiche(rp) : paquetModeste(rp);
    const fam = (c: Cote): [number, number] | null => (c.familier === "modeste" ? [entier(rp, 5), entier(rp, 2)] : (c.familier ?? null));
    const familiers: [[number, number] | null, [number, number] | null] = [fam(x), fam(y)];
    const G = nouveauDuel({ paquets: [d0, d1], machines: [x.machine, y.machine], graine: graineEparpillee(graine * 7919 + g), familiers });
    while (!G.fini) {
      debutDeManche(G);
      for (let ci = 0; ci < 2; ci++) {
        const m = choisirDefausse(G.camps[ci]!, G.camps[1 - ci]!);
        if (m) defausser(G, ci, m);
      }
      resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
    }
    const r = G.fini.gagnant === -1 ? 0.5 : G.fini.gagnant === 0 ? 1 : 0;
    gagne += g % 2 ? 1 - r : r;
    manches += G.fini.manches;
  }
  return { gagne: (100 * gagne) / n, manches: manches / n };
}

const virgule = (x: number): string => x.toFixed(1).replace(".", ",");
/** Une ligne de l'essai : deux graines, et la moyenne. */
export function ligne(nom: string, a: Cote, b: Cote, n: number): { moyenne: number; manches: number; texte: string } {
  const r1 = serie(a, b, 1, n), r2 = serie(a, b, 2, n);
  const moyenne = (r1.gagne + r2.gagne) / 2, manches = (r1.manches + r2.manches) / 2;
  return { moyenne, manches, texte: `${nom} : ${virgule(r1.gagne)} et ${virgule(r2.gagne)} sur 100 (moyenne ${virgule(moyenne)}) ; ${virgule(manches)} manches` };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/essai-main-de-gaulois.ts")) {
  const n = Number(process.env.N ?? 1000);
  const modeste: Cote = { machine: ECONOME, familier: "modeste" };
  const lignes: [string, Cote, Cote][] = [
    ["modeste et familier commun contre modeste et familier commun (le hasard)", modeste, modeste],
    ...FAMILLES_DE_FAMILIERS.map((f, i): [string, Cote, Cote] => [`riche et ${f} légendaire contre modeste et familier commun ou peu commun`, { machine: ECONOME, riche: true, familier: [i, 4] }, modeste]),
    ["riche sans familier contre modeste sans familier", { machine: ECONOME, riche: true }, { machine: ECONOME }],
    ["talent : économe contre gloutonne (modeste, familier commun ou peu commun)", modeste, { machine: GLOUTON, familier: "modeste" }],
    ["talent : gloutonne contre hasard", { machine: GLOUTON, familier: "modeste" }, { machine: HASARD, familier: "modeste" }],
  ];
  for (const [nom, a, b] of lignes) console.log(ligne(nom, a, b, n).texte);
}
