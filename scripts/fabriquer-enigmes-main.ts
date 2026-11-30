/**
 * Fabrique les énigmes de « La main de Gaulois » (`src/lib/village/main-enigmes-liste.ts`) depuis de vrais duels entre deux
 * machines économes, avec le moteur du site :
 * - des paquets de 20 cartes tirés au hasard, 4 par emplacement, de la base à l'épique, et des familiers sans les Drôles
 *   (aucune chance ne joue alors : depuis la version 2 des règles, seule la farce des Drôles est un tirage) ;
 * - une manche par duel, tirée au hasard : une fois les défausses faites et la pose de la machine choisie, on essaie toutes
 *   les poses permises de ta main ; le territoire de la machine devient l'une des trois plus grosses pertes qu'elles lui
 *   feraient (le reste de la situation est celui du vrai duel), et l'on garde l'énigme si peu de poses gagnent alors ;
 * - facile : de 10 à 35 poses sur 100 gagnent ; moyenne : 6 au plus, et le plus gros score gagne ; rusée : 10 au plus, et
 *   le plus gros score ne gagne pas.
 * Chaque manche essayée est vérifiée : rebâtie seule (`duelDeLEnigme`), chaque pose y donne le même résultat que dans le
 * vrai duel.
 *
 * Usage : `npx tsx scripts/fabriquer-enigmes-main.ts` (écrit le fichier ; `VOIR=1` imprime seulement).
 */
import { writeFileSync } from "node:fs";
import {
  avantLaPose,
  CARTES_DE_LA_MAIN, ECONOME, choisir, debutDeManche, entier, hasardDe, meilleurePose, melanger,
  nouveauDuel, refusDeLaPose, resoudre, scoreDe,
} from "../supabase/functions/code-discord/duel/main/index.ts";
import type { CarteDeLaMain, Duel, Hasard } from "../supabase/functions/code-discord/duel/main/index.ts";
import { duelDeLEnigme, jouerLEnigme, posesDeLEnigme } from "../src/lib/village/main-enigmes.ts";
import type { CampDEnigme, EnigmeDeLaMain } from "../src/lib/village/main-enigmes.ts";
import { graineEparpillee } from "./essai-main-de-gaulois.ts";

const SANS_CHANCE: readonly (readonly CarteDeLaMain[])[] = [0, 1, 2, 3, 4].map((s) => CARTES_DE_LA_MAIN.filter((c) => c.slot === s && c.rar <= 3));
/** Un paquet de 20 cartes sans chance : 4 par emplacement, une carte une fois. */
function paquetSansChance(h: Hasard): CarteDeLaMain[] {
  return SANS_CHANCE.flatMap((r) => melanger(r.slice(), h).slice(0, 4));
}

const copie = (G: Duel): Duel => ({
  ...G,
  hasard: { graine: G.hasard.graine },
  camps: G.camps.map((c) => ({
    ...c, paquet: c.paquet.slice(), pioche: c.pioche.slice(), main: c.main.slice(), defausse: c.defausse.slice(),
    armes: c.armes.map((x) => ({ ...x })), otages: c.otages.map((x) => ({ ...x })), poseesId: { ...c.poseesId }, reserve: c.reserve.slice(),
  })) as unknown as Duel["camps"],
});

function campDe(G: Duel, ci: number, cartes: readonly number[]): CampDEnigme {
  const c = G.camps[ci]!;
  return {
    cartes: cartes.map((p) => c.paquet[p]!.id), vie: c.vie, vieMax: c.vieMax, elan: c.elan, pan: c.pan, coupBonus: c.coupBonus,
    fuseeFaite: c.fuseeFaite, limite: c.limite, moins: c.moins, saign: c.saign, basUses: c.basUses, perte: c.perte, comp: c.comp, compN: c.compN,
    issue: c.issue,
    ...(c.serieP ? { serieP: c.serieP } : {}),
    ...(c.souffle ? { souffle: c.souffle } : {}),
    ...(cartes.some((p) => c.poseesId[c.paquet[p]!.id]) ? { posees: Object.fromEntries(cartes.map((p) => c.paquet[p]!.id).filter((id) => c.poseesId[id]).map((id) => [id, c.poseesId[id]!])) } : {}),
  };
}

type Candidate = EnigmeDeLaMain & { ratio: number; comb: number };
const candidats: Candidate[] = [];

for (let d = 0; d < Number(process.env.DUELS ?? 8000); d++) {
  const rp = hasardDe(graineEparpillee(d * 7 + 3));
  const familiers: [[number, number], [number, number]] = [[entier(rp, 4), entier(rp, 5)], [entier(rp, 4), entier(rp, 5)]];
  const G = nouveauDuel({ paquets: [paquetSansChance(rp), paquetSansChance(rp)], machines: [ECONOME, ECONOME], graine: graineEparpillee(d * 31 + 11), familiers });
  const mancheEssayee = 3 + entier(rp, 10);
  while (!G.fini) {
    debutDeManche(G);
    // la réserve, la relance, la défausse et le chef de chaque machine (version 3)
    for (let ci = 0; ci < 2; ci++) avantLaPose(G, ci);
    const poseMachine = choisir(G.camps[1], G.camps[0], G.hasard);
    const moi = G.camps[0];
    // une manche par duel, tirée au hasard dès la troisième
    // (version 3 : jamais quand un piège attend sur la planche ou qu'une carte est prise, ce qu'une énigme ne dit pas)
    if (G.num === mancheEssayee && moi.main.length >= 6 && poseMachine && G.camps.every((c) => !c.armes.length && !c.otages.length)) {
      const e0: EnigmeDeLaMain = {
        id: "", niveau: 1, manche: G.num, front: moi.front, toi: campDe(G, 0, moi.main),
        machine: campDe(G, 1, G.camps[1].main.filter((_, i) => poseMachine & (1 << i))),
        solution: [], gagnantes: 0, permises: 0,
      };
      const n = moi.main.length, rangsDe = (m: number) => [...Array(n).keys()].filter((i) => m & (1 << i));
      // ce que chaque pose enlèverait à la machine : son territoire de l'énigme sera l'une des plus grosses pertes
      const pertes = new Set<number>();
      for (let m = 1; m < 1 << n; m++) {
        if (refusDeLaPose(moi, m)) continue;
        const r = jouerLEnigme(e0, rangsDe(m)).rapport;
        pertes.add(r.vieAvant[1] - r.vieApres[1]);
        // le même résultat que dans le vrai duel : l'énigme est bien rebâtie
        const vrai = resoudre(copie(G), [m, poseMachine]);
        if (vrai.vieApres[1] !== r.vieApres[1] || vrai.vieApres[0] !== r.vieApres[0]) throw new Error(`énigme mal rebâtie (duel ${d}, manche ${G.num})`);
      }
      for (const v of [...pertes].filter((x) => x >= 5 && x <= e0.machine.vieMax).sort((a, b) => b - a).slice(0, 3)) {
        const e: EnigmeDeLaMain = { ...e0, machine: { ...e0.machine, vie: v } };
        const { permises, gagnantes } = posesDeLEnigme(e);
        if (!gagnantes.length) continue;
        const G2 = duelDeLEnigme(e), toi = G2.camps[0];
        const gros = meilleurePose(toi, G2.camps[1], 0), ratio = gagnantes.length / permises.length;
        const grosGagne = gagnantes.includes(gros);
        const niveau = !grosGagne && ratio <= 0.1 ? 3 : grosGagne && ratio <= 0.06 ? 2 : ratio >= 0.1 && ratio <= 0.35 ? 1 : 0;
        if (!niveau) continue;
        // la solution montrée : la gagnante au plus gros score, puis au moins de cartes
        const sc = (m: number) => scoreDe(rangsDe(m).map((i) => toi.paquet[i]!), toi, G2.camps[1]);
        const sol = [...gagnantes].sort((a, b) => sc(b)[0] - sc(a)[0] || bits(a) - bits(b))[0]!;
        candidats.push({ ...e, niveau: niveau as 1 | 2 | 3, solution: rangsDe(sol), gagnantes: gagnantes.length, permises: permises.length, ratio, comb: sc(sol)[1] });
        break;
      }
    }
    resoudre(G, [choisir(moi, G.camps[1], G.hasard), poseMachine]);
  }
}
function bits(m: number): number {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
}
if (process.env.VOIR === "2") for (const c of candidats) console.log(c.niveau, c.manche, c.gagnantes, c.permises, c.toi.vie, c.machine.vie, c.toi.cartes.join(","));

/** Dix par niveau, des combinaisons et des manches variées : la plus rare d'abord, puis l'ordre des duels. */
const choisies: EnigmeDeLaMain[] = [];
for (const niveau of [1, 2, 3] as const) {
  const l = candidats.filter((c) => c.niveau === niveau);
  const vus = new Map<string, number>();
  const pris: Candidate[] = [];
  for (let tour = 0; tour < 4 && pris.length < 10; tour++)
    for (const c of l) {
      const k = `${c.comb}|${c.manche >= 12 ? "u" : "-"}|${c.toi.cartes.length}`;
      if (pris.length >= 10 || pris.includes(c) || (vus.get(k) ?? 0) > tour) continue;
      vus.set(k, (vus.get(k) ?? 0) + 1);
      pris.push(c);
    }
  pris.sort((a, b) => b.ratio - a.ratio);
  pris.forEach((c, i) => {
    choisies.push({
      id: `${["", "facile", "moyenne", "rusee"][niveau]}-${i + 1}`, niveau: c.niveau, manche: c.manche, front: c.front, toi: c.toi, machine: c.machine,
      solution: c.solution, gagnantes: c.gagnantes, permises: c.permises,
    });
  });
  console.log(`niveau ${niveau} : ${l.length} candidates, ${pris.length} gardées ; poses gagnantes ${pris.map((c) => `${c.gagnantes}/${c.permises}`).join(", ")}`);
}

const texte = `/**
 * Les énigmes de « La main de Gaulois » : écrit par scripts/fabriquer-enigmes-main.ts ; ne pas modifier à la main. Vérifiées
 * par tests/unit/main-enigmes.test.ts.
 */
import type { EnigmeDeLaMain } from "./main-enigmes";

export const ENIGMES_DE_LA_MAIN: readonly EnigmeDeLaMain[] = ${JSON.stringify(choisies)};
`;
if (process.env.VOIR) console.log(JSON.stringify(choisies[0]));
else writeFileSync("src/lib/village/main-enigmes-liste.ts", texte);
