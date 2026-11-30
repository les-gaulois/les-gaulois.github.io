/**
 * L'essai des boss du jour de « La main de Gaulois » (phase 5, 28 novembre 2026), avec le moteur entier du site
 * (`duel/main/`) : pour chaque boss, la part de duels, sur 100, qu'un joueur de bon sens (la machine économe) gagne contre
 * lui (machine économe, son paquet à thème, son familier, son territoire en plus), avec :
 * - le paquet de départ et un familier commun ou peu commun tiré au hasard (la ligne qui règle le territoire du boss, pour
 *   s'approcher de la cible de « Coup pour coup » : 46, 42, 36, 32 ou 30 selon la rareté du Gaulois unique) ;
 * - un paquet riche et un familier légendaire (pour voir l'écart que fait une grande collection) ;
 * - la machine gloutonne et le paquet de départ (un joueur moins fin).
 * Deux graines de N duels par ligne, toutes éparpillées, et une graine neuve à chaque manche, comme le serveur.
 *
 * Usage : `npx tsx scripts/essai-main-boss.ts` (N=600 par graine) ; `REGLER=1` cherche, pour chaque boss, le territoire en
 * plus (de -150 à 150, par 5) le plus proche de sa cible, sans rien écrire ; `BOSS=givre,dragon` ne joue que ces boss.
 */
import {
  avantLaPose,
  ECONOME, GLOUTON, PAQUET_DE_DEPART, cartesDuPaquet, choisir, debutDeManche, entier, hasardDe,
  nouveauDuel, resoudre,
} from "../supabase/functions/code-discord/duel/main/index.ts";
import { BOSS_DE_LA_MAIN, cartesDuBoss, cibleDuBoss, familierDuBoss, poserLeBoss } from "../supabase/functions/code-discord/duel/main/boss.ts";
import type { BossDeLaMain } from "../supabase/functions/code-discord/duel/main/boss.ts";
import { graineEparpillee, paquetRiche } from "./essai-main-de-gaulois.ts";

type Joueur = { machine: number; riche?: boolean; legendaire?: boolean };

/** La part de points, sur 100, que le joueur prend contre le boss sur `n` duels de la graine `graine`. */
export function contreLeBoss(boss: BossDeLaMain, j: Joueur, graine: number, n: number): { gagne: number; manches: number } {
  let gagne = 0, manches = 0;
  for (let g = 0; g < n; g++) {
    const rp = hasardDe(graineEparpillee(graine * 100003 + g * 7 + 1));
    const paquet = j.riche ? paquetRiche(rp) : cartesDuPaquet(PAQUET_DE_DEPART);
    const familier: [number, number] = j.legendaire ? [entier(rp, 5), 4] : [entier(rp, 5), entier(rp, 2)];
    const G = nouveauDuel({ paquets: [paquet, cartesDuBoss(boss)], machines: [j.machine, boss.machine], graine: graineEparpillee(graine * 7919 + g), familiers: [familier, familierDuBoss(boss)] });
    poserLeBoss(G, boss);
    while (!G.fini) {
      // une graine neuve à chaque manche, comme le serveur (le front de la manche s'y lit)
      debutDeManche(G, graineEparpillee(graine * 104729 + g * 211 + G.num + 1));
      // la réserve, la relance, la défausse et le chef de chaque machine (version 3)
      for (let ci = 0; ci < 2; ci++) avantLaPose(G, ci);
      resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
    }
    gagne += G.fini.gagnant === 0 ? 1 : G.fini.gagnant === -1 ? 0.5 : 0;
    manches += G.fini.manches;
  }
  return { gagne: (100 * gagne) / n, manches: manches / n };
}

const moyenne = (boss: BossDeLaMain, j: Joueur, n: number): { gagne: number; manches: number } => {
  const a = contreLeBoss(boss, j, 1, n), b = contreLeBoss(boss, j, 2, n);
  return { gagne: (a.gagne + b.gagne) / 2, manches: (a.manches + b.manches) / 2 };
};
const virgule = (x: number): string => x.toFixed(1).replace(".", ",");

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/essai-main-boss.ts")) {
  const n = Number(process.env.N ?? 600);
  const seuls = process.env.BOSS?.split(",");
  for (const boss of BOSS_DE_LA_MAIN) {
    if (seuls && !seuls.includes(boss.id)) continue;
    const cible = cibleDuBoss(boss);
    if (process.env.REGLER) {
      let meilleur = { t: 0, machine: ECONOME, gagne: 0, ecart: 1e9 };
      // l'économe d'abord ; si elle est déjà trop dure sans territoire en plus, la gloutonne
      for (const machine of [ECONOME, GLOUTON]) {
        for (let t = -150; t <= 150; t += 5) {
          const gagne = moyenne({ ...boss, territoire: t, machine }, { machine: ECONOME }, n).gagne;
          if (Math.abs(gagne - cible) < meilleur.ecart) meilleur = { t, machine, gagne, ecart: Math.abs(gagne - cible) };
          if (gagne < cible - 4) break;
        }
        if (meilleur.ecart <= 2) break;
      }
      console.log(`${boss.id} (${boss.rarete}, cible ${cible}) : ${meilleur.machine === ECONOME ? "économe" : "gloutonne"}, ${meilleur.t} de territoire en plus, ${virgule(meilleur.gagne)} sur 100`);
      continue;
    }
    const depart = moyenne(boss, { machine: ECONOME }, n), riche = moyenne(boss, { machine: ECONOME, riche: true, legendaire: true }, n);
    const glouton = moyenne(boss, { machine: GLOUTON }, n);
    console.log(
      `${boss.id} (${boss.rarete}, cible ${cible}, ${boss.territoire} de territoire en plus) : départ ${virgule(depart.gagne)}, ` +
        `riche et légendaire ${virgule(riche.gagne)}, gloutonne ${virgule(glouton.gagne)} ; ${virgule(depart.manches)} manches`,
    );
  }
}
