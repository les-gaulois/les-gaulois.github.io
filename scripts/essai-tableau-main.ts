/**
 * L'essai contre le hasard du tableau des duellistes avec « La main de Gaulois » (`npx tsx scripts/essai-tableau-main.ts
 * [mondes] [dossier]`, 60 mondes par défaut) : joue les saisons simulées (`src/lib/village/essai-tableau-main.ts`) en deux
 * variantes, le boss du jour et les salles seulement, puis avec les trois machines en plus ; garde les relevés dans
 * `dossier` (par défaut `.cache/essai-tableau-main/`, hors de Git), puis juge la vraie règle du tableau
 * (`src/lib/village/tableau-duel.ts`), comme `scripts/essai-tableau-duel-juger.ts` le fait pour « Coup pour coup » :
 * - le premier est-il l'un des plus forts, plus souvent qu'un Gaulois tiré au sort parmi les classés ?
 * - qui joue tout ce qu'il peut, ou qui a un ami qui perd exprès, passe-t-il devant son témoin de même force (50 : rien) ?
 * - à force égale, une collection riche passe-t-elle devant une modeste ?
 * `MONDE=k` joue seulement le monde k des deux variantes (pour lancer plusieurs processus à la fois) ; `JUGER=1` juge seulement.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TALENTS_DE_LA_MAIN, creerMondeDeLaMain, forcesDesTalentsDeLaMain, jouerLaSaisonDeLaMain } from "../src/lib/village/essai-tableau-main";
import type { GauloisDeLaMain } from "../src/lib/village/essai-tableau-main";
import { REGLES_DU_TABLEAU, retenus, tableauDeLaSaison, tableauDeLaSemaine } from "../src/lib/village/tableau-duel";
import type { ResultatDuTableau } from "../src/lib/village/tableau-duel";

const MONDES = Number(process.argv[2] ?? 60);
const DOSSIER = process.argv[3] ?? ".cache/essai-tableau-main";
const VARIANTES = [
  { nom: "boss et salles", machines: false },
  { nom: "boss, machines et salles", machines: true },
] as const;
mkdirSync(DOSSIER, { recursive: true });

type Monde = { gaulois: GauloisDeLaMain[]; resultats: ResultatDuTableau[] };

if (!process.env.JUGER) {
  if (!existsSync(join(DOSSIER, "forces.json"))) {
    const t0 = Date.now();
    const forces = forcesDesTalentsDeLaMain(400);
    writeFileSync(join(DOSSIER, "forces.json"), JSON.stringify(forces));
    console.log("Forces contre l'économe :", TALENTS_DE_LA_MAIN.map((t, i) => `${t.nom} ${forces[i]!.toFixed(1)}`).join(", "), `(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  const seul = process.env.MONDE === undefined ? null : Number(process.env.MONDE);
  for (let k = 0; k < MONDES; k++) {
    if (seul !== null && k !== seul) continue;
    for (const [v, variante] of VARIANTES.entries()) {
      const f = join(DOSSIER, `v${v}-monde-${k}.json`);
      if (existsSync(f)) continue;
      const t0 = Date.now();
      const gaulois = creerMondeDeLaMain(1000 + k * 7919);
      const resultats = jouerLaSaisonDeLaMain(gaulois, 5000 + k * 104729, { machines: variante.machines });
      writeFileSync(f, JSON.stringify({ gaulois, resultats } satisfies Monde));
      console.log(`${variante.nom}, monde ${k} : ${resultats.length} résultats, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
  }
}

if (process.env.MONDE === undefined) {
  const FORCES = JSON.parse(readFileSync(join(DOSSIER, "forces.json"), "utf8")) as number[];
  /** Les « plus forts » d'un tableau : à 3 points ou moins de la plus grande force. */
  const ECART = 3;
  interface Compte {
    tableaux: number;
    premierFort: number;
    hasardFort: number;
    classes: number;
    devant: Record<"volume" | "ami", [number, number]>;
    riche: [number, number];
  }
  const neuf = (): Compte => ({ tableaux: 0, premierFort: 0, hasardFort: 0, classes: 0, devant: { volume: [0, 0], ami: [0, 0] }, riche: [0, 0] });
  const noter = (c: Compte, t: { joueur: string }[], m: Monde): void => {
    if (t.length < 2) return;
    const g = (id: string) => m.gaulois[Number(id)]!;
    const fs = t.map((x) => FORCES[g(x.joueur).talent]!), max = Math.max(...fs);
    c.tableaux++;
    c.classes += t.length;
    if (fs[0]! >= max - ECART) c.premierFort++;
    c.hasardFort += fs.filter((v) => v >= max - ECART).length / fs.length;
    t.forEach((x, i) =>
      t.forEach((y, j) => {
        const a = g(x.joueur), b = g(y.joueur);
        if (a.role !== "honnete" || b.role !== "honnete" || a.talent !== b.talent || a.garde !== "riche" || b.garde !== "modeste") return;
        c.riche[0] += i < j ? 1 : 0;
        c.riche[1]++;
      }),
    );
    const place = new Map(t.map((x, i) => [g(x.joueur).role, i]));
    const tem = place.get("temoin");
    if (tem === undefined) return;
    for (const k of ["volume", "ami"] as const) {
      const p = place.get(k);
      if (p === undefined) continue;
      c.devant[k][0] += p < tem ? 1 : 0;
      c.devant[k][1]++;
    }
  };
  const sur100 = (a: number, b: number): number => Math.round((100 * a) / Math.max(1, b));
  console.log(`Forces contre l'économe : ${TALENTS_DE_LA_MAIN.map((t, i) => `${t.nom} ${FORCES[i]!.toFixed(0)}`).join(", ")}.`);
  for (const [v, variante] of VARIANTES.entries()) {
    const mondes: Monde[] = readdirSync(DOSSIER).filter((f) => f.startsWith(`v${v}-monde-`)).map((f) => JSON.parse(readFileSync(join(DOSSIER, f), "utf8")) as Monde);
    const sem = neuf(), sai = neuf();
    for (const m of mondes) {
      for (let w = 0; w < 6; w++) {
        const tous = m.resultats.filter((x) => (x.semaine as number) <= w);
        noter(sem, tableauDeLaSemaine(retenus(tous.filter((x) => x.semaine === w)), tous), m);
      }
      noter(sai, tableauDeLaSaison(retenus(m.resultats), m.resultats), m);
    }
    console.log(`\n${variante.nom} (${mondes.length} saisons ; classé dès ${REGLES_DU_TABLEAU.minimumSemaine} duels la semaine, ${REGLES_DU_TABLEAU.minimumSaison} la saison) :`);
    for (const [quand, c] of [["Semaine", sem], ["Saison", sai]] as const) {
      console.log(
        `  ${quand} (${c.tableaux} tableaux, ${(c.classes / Math.max(1, c.tableaux)).toFixed(1)} classés en moyenne) : le premier est l'un des plus forts ` +
          `${sur100(c.premierFort, c.tableaux)} fois sur 100 (tiré au sort : ${sur100(c.hasardFort, c.tableaux)}) ; devant son témoin : qui joue tout ` +
          `${sur100(...c.devant.volume)}, qui a un ami qui perd exprès ${sur100(...c.devant.ami)} ; riche devant modeste à force égale ${sur100(...c.riche)}.`,
      );
    }
  }
}
