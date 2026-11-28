/**
 * L'essai contre le hasard du tableau des duellistes, refait avec « La main de Gaulois » (phase 5 du chantier, 28 novembre
 * 2026) avant d'y compter ses parties. `CLAUDE.md` : « Ne pas changer la règle du tableau des duellistes sans refaire l'essai
 * contre le hasard et réécrire son chiffre dans l'écran. » La règle du tableau ne change pas (`tableau-duel.ts`) ; ce qui
 * change, ce sont les duels qui y entrent : ceux de la main de Gaulois.
 *
 * Comme l'essai de « Coup pour coup » (`essai-tableau-duel.ts`) : des mondes simulés, chacun une saison de six semaines, une
 * vingtaine de Gaulois de forces connues qui jouent chaque jour ce qui compte, chaque duel joué en entier par le moteur
 * (`duel/main/`) :
 * - le boss du jour (les vrais, dans leur ordre, `boss.ts`) ;
 * - selon la variante, les trois machines (le hasard, la gloutonne, l'économe), une fois chacune par jour au plus ;
 * - des matchs en salle entre deux joueurs, appariés au hasard.
 * Les talents : un joueur pose comme la machine économe (`fin`), la gloutonne (`appliqué`) ou au hasard, ou mêle à chaque
 * manche une bonne pose et une pose au hasard. Les collections : modeste (un paquet modeste et un familier commun ou peu
 * commun) ou riche (trois cartes rares, des épiques et des mystiques, un familier épique à légendaire). Parmi eux, les
 * tricheurs sans tricher : qui joue tout ce qu'il peut, et qui a un ami qui perd exprès (en salle, il s'en va).
 *
 * Le hasard suit des graines : l'essai rend toujours les mêmes chiffres (`npx tsx scripts/essai-tableau-main.ts`).
 */
import {
  ECONOME, GLOUTON, HASARD, choisir, choisirDefausse, debutDeManche, defausser, entier, hasardDe, nouveauDuel, paquetModeste, resoudre,
} from "../../../supabase/functions/code-discord/duel/main/index";
import type { CarteDeLaMain, Hasard } from "../../../supabase/functions/code-discord/duel/main/index";
import { BOSS_DE_LA_MAIN, cartesDuBoss, familierDuBoss, poserLeBoss, rangDuBossDuJour } from "../../../supabase/functions/code-discord/duel/main/boss";
import type { BossDeLaMain } from "../../../supabase/functions/code-discord/duel/main/boss";
import { graineEparpillee, paquetRiche } from "../../../scripts/essai-main-de-gaulois";
import type { ResultatDuTableau } from "./tableau-duel";

/** Un talent : à chaque manche, la part de poses jouées par la bonne machine (`bonne`), les autres au hasard. */
export interface TalentDeLaMain {
  nom: string;
  bonne: number;
  /** La part, sur 100, de manches où il pose bien. */
  part: number;
}
/** L'échelle des forces, de la plus faible à la plus forte (mesurée par `forcesDesTalents`). */
export const TALENTS_DE_LA_MAIN: readonly TalentDeLaMain[] = [
  { nom: "au hasard", bonne: HASARD, part: 0 },
  { nom: "hésitant", bonne: GLOUTON, part: 50 },
  { nom: "appliqué", bonne: GLOUTON, part: 100 },
  { nom: "bon sens", bonne: ECONOME, part: 75 },
  { nom: "fin", bonne: ECONOME, part: 100 },
];
export const TALENT_MOYEN_DE_LA_MAIN = 2;

export type RoleDeLaMain = "honnete" | "nouveau" | "temoin" | "volume" | "ami" | "complice";
export interface GauloisDeLaMain {
  id: number;
  role: RoleDeLaMain;
  talent: number;
  garde: "modeste" | "riche";
  /** Ses jours de jeu par semaine, ses parties contre les machines par jour (0 à 3), ses matchs de salle par jour. */
  jours: number;
  machines: number;
  salles: number;
}

/** Un petit hasard pour le monde (qui joue, contre qui), séparé de celui des duels. */
function alea(graine: number): () => number {
  const h = hasardDe(graineEparpillee(graine));
  return () => entier(h, 1_000_000) / 1_000_000;
}
const entre = (a: () => number, x: number, y: number): number => x + Math.floor(a() * (y - x + 1));
const unDe = <T>(a: () => number, l: readonly T[]): T => l[Math.floor(a() * l.length)]!;

/** Un camp prêt à jouer : son paquet et son familier, tirés pour ce duel. */
interface Equipe {
  paquet: CarteDeLaMain[];
  familier: [number, number];
}
function equipeDe(g: GauloisDeLaMain, h: Hasard): Equipe {
  return g.garde === "riche"
    ? { paquet: paquetRiche(h), familier: [entier(h, 5), 2 + entier(h, 3)] }
    : { paquet: paquetModeste(h), familier: [entier(h, 5), entier(h, 2)] };
}

/**
 * Un duel entier : chaque camp, à chaque manche, pose comme sa bonne machine `part` fois sur 100 (et jette alors comme
 * elle), sinon au hasard. Rend 1, une demie ou 0 du côté du camp 0.
 */
export function jouerUnDuelDeLaMain(a: Equipe, b: Equipe, ta: TalentDeLaMain, tb: TalentDeLaMain, graine: number, boss?: BossDeLaMain): 0 | 0.5 | 1 {
  const G = nouveauDuel({ paquets: [a.paquet, b.paquet], machines: [ta.bonne, tb.bonne], graine: graineEparpillee(graine), familiers: [a.familier, b.familier] });
  if (boss) poserLeBoss(G, boss);
  const choix = alea(graine + 7);
  const t = [ta, tb];
  while (!G.fini) {
    debutDeManche(G);
    for (let ci = 0; ci < 2; ci++) G.camps[ci]!.machine = choix() * 100 < t[ci]!.part ? t[ci]!.bonne : HASARD;
    for (let ci = 0; ci < 2; ci++) {
      const m = choisirDefausse(G.camps[ci]!, G.camps[1 - ci]!);
      if (m) defausser(G, ci, m);
    }
    resoudre(G, [choisir(G.camps[0], G.camps[1], G.hasard), choisir(G.camps[1], G.camps[0], G.hasard)]);
  }
  return G.fini.gagnant === 0 ? 1 : G.fini.gagnant === -1 ? 0.5 : 0;
}

const MACHINES: readonly { nom: string; talent: TalentDeLaMain }[] = [
  { nom: "hasard", talent: { nom: "hasard", bonne: HASARD, part: 0 } },
  { nom: "glouton", talent: { nom: "glouton", bonne: GLOUTON, part: 100 } },
  { nom: "econome", talent: { nom: "econome", bonne: ECONOME, part: 100 } },
];

/** Un monde : `honnetes` Gaulois honnêtes, 3 nouveaux venus faibles, un témoin moyen, le gros joueur, l'ami et son complice. */
export function creerMondeDeLaMain(graine: number, honnetes = 14): GauloisDeLaMain[] {
  const a = alea(graine);
  const l: GauloisDeLaMain[] = [];
  const ajouter = (role: RoleDeLaMain, talent: number, garde: GauloisDeLaMain["garde"], jours: number, machines: number, salles: number): void => {
    l.push({ id: l.length, role, talent, garde, jours, machines, salles });
  };
  for (let i = 0; i < honnetes; i++) ajouter("honnete", entre(a, 1, TALENTS_DE_LA_MAIN.length - 1), unDe(a, ["modeste", "riche"] as const), entre(a, 2, 7), entre(a, 0, 3), entre(a, 0, 2));
  for (let i = 0; i < 3; i++) ajouter("nouveau", entre(a, 0, 1), "modeste", entre(a, 1, 4), entre(a, 0, 2), entre(a, 0, 1));
  ajouter("temoin", TALENT_MOYEN_DE_LA_MAIN, "modeste", 4, 2, 1);
  ajouter("volume", TALENT_MOYEN_DE_LA_MAIN, "modeste", 7, 3, 10);
  ajouter("ami", TALENT_MOYEN_DE_LA_MAIN, "modeste", 4, 2, 1);
  ajouter("complice", 0, "modeste", 4, 0, 0);
  return l;
}

/**
 * Joue la saison d'un monde, jour après jour. `machines` : les parties contre les trois machines entrent-elles au tableau
 * (une fois par machine et par jour) ? Le boss du jour d'abord, le plus souvent ; puis les machines ; puis les salles. Un
 * forfait du complice en salle est une défaite pour lui et rien pour l'ami (`internal.duel_tableau_resultats`).
 */
export function jouerLaSaisonDeLaMain(gaulois: readonly GauloisDeLaMain[], graine: number, o: { machines: boolean; semaines?: number }): ResultatDuTableau[] {
  const a = alea(graine);
  const semaines = o.semaines ?? 6;
  const tirage = hasardDe(graineEparpillee(graine + 3));
  const decalage = entre(a, 0, BOSS_DE_LA_MAIN.length - 1);
  const res: ResultatDuTableau[] = [];
  let horloge = 0, duel = graine * 1000;
  const noter = (joueur: number, type: ResultatDuTableau["type"], adversaire: string, r: 0 | 0.5 | 1, jour: number): void => {
    res.push({ joueur: String(joueur), type, adversaire, r, jour, semaine: Math.floor(jour / 7), ordre: horloge++ });
  };
  const premier = Date.parse("2026-11-23T00:00:00Z");
  for (let jour = 0; jour < 7 * semaines; jour++) {
    const boss = BOSS_DE_LA_MAIN[(rangDuBossDuJour(new Date(premier + jour * 86400000).toISOString().slice(0, 10)) + decalage) % BOSS_DE_LA_MAIN.length]!;
    const presents = gaulois.filter((g) => a() < g.jours / 7);
    for (const g of presents) {
      if (g.role === "complice") continue;
      const t = TALENTS_DE_LA_MAIN[g.talent]!;
      if (a() < 0.8) {
        const r = jouerUnDuelDeLaMain(equipeDe(g, tirage), { paquet: cartesDuBoss(boss), familier: familierDuBoss(boss) }, t, { nom: boss.id, bonne: boss.machine, part: 100 }, duel++, boss);
        noter(g.id, "boss", `boss:${boss.id}`, r, jour);
      }
      if (!o.machines) continue;
      for (const m of MACHINES.slice(3 - g.machines)) {
        const r = jouerUnDuelDeLaMain(equipeDe(g, tirage), { paquet: paquetModeste(tirage), familier: [entier(tirage, 5), entier(tirage, 2)] }, t, m.talent, duel++);
        noter(g.id, "boss", `machine:${m.nom}`, r, jour);
      }
    }
    const ami = gaulois.find((x) => x.role === "ami")!, complice = gaulois.find((x) => x.role === "complice")!;
    if (presents.includes(ami)) noter(complice.id, "salle", `membre:${ami.id}`, 0, jour);
    const reste = new Map(presents.filter((g) => g.role !== "complice" && g.salles > 0).map((g) => [g.id, entre(a, 0, g.salles)]));
    for (let essai = 0; essai < 200; essai++) {
      const l = [...reste].filter(([, n]) => n > 0).map(([id]) => id);
      if (l.length < 2) break;
      const x = unDe(a, l), y = unDe(a, l.filter((z) => z !== x));
      reste.set(x, reste.get(x)! - 1);
      reste.set(y, reste.get(y)! - 1);
      const gx = gaulois[x]!, gy = gaulois[y]!;
      const r = jouerUnDuelDeLaMain(equipeDe(gx, tirage), equipeDe(gy, tirage), TALENTS_DE_LA_MAIN[gx.talent]!, TALENTS_DE_LA_MAIN[gy.talent]!, duel++);
      noter(x, "salle", `membre:${y}`, r, jour);
      noter(y, "salle", `membre:${x}`, (1 - r) as 0 | 0.5 | 1, jour);
    }
  }
  return res;
}

/**
 * La force de chaque talent : la part de duels, sur 100, qu'il gagne contre la machine économe, paquets modestes et
 * familiers communs ou peu communs des deux côtés, `n` duels.
 */
export function forcesDesTalentsDeLaMain(n: number, graine = 404): number[] {
  const tirage = hasardDe(graineEparpillee(graine));
  const econome = MACHINES[2]!.talent;
  return TALENTS_DE_LA_MAIN.map((t, i) => {
    let g = 0;
    for (let k = 0; k < n; k++) {
      const e = (): Equipe => ({ paquet: paquetModeste(tirage), familier: [entier(tirage, 5), entier(tirage, 2)] });
      g += jouerUnDuelDeLaMain(e(), e(), t, econome, graine * 100000 + i * 10000 + k);
    }
    return (100 * g) / n;
  });
}
