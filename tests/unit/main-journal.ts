/**
 * Le journal du hasard d'une partie de « La main de Gaulois » (migration 20261129001000_main_de_gaulois_salles) : les
 * pioches mélangées par le serveur et la graine de chaque manche, jamais montrés à l'écran. Les tests le relisent pour
 * nourrir le moteur TypeScript (options `pioches` et `melangeur` de `nouveauDuel`, graine de `debutDeManche`) et rejouer la
 * partie au bit près.
 */
import type { PGlite } from "@electric-sql/pglite";
import { expect } from "vitest";
import { RESERVE_MODESTE, cartesDuPaquet } from "../../supabase/functions/code-discord/duel/main/index.ts";
import type { Melangeur } from "../../supabase/functions/code-discord/duel/main/index.ts";

/** Une pioche mélangée par le serveur : la manche (0 : le début), le camp du moteur et les places, tirées par la fin. */
export interface MelangeDuServeur {
  manche: number;
  camp: number;
  pioche: number[];
}

export interface JournalDuHasard {
  /** Relit le journal : après chaque appel du serveur qui a pu mélanger ou ouvrir une manche. */
  relire(): Promise<void>;
  /** Les deux pioches du début, camp 0 puis camp 1. */
  pioches(): [number[], number[]];
  /** La graine tirée à l'ouverture de la manche `n` (de 1 à …). */
  graine(n: number): number;
  /** Le mélange du moteur : rend, dans l'ordre, les défausses mélangées par le serveur. */
  melangeur: Melangeur;
  /** Les mélanges du journal que le moteur n'a pas encore lus (0 à la fin d'une partie bien rejouée). */
  restants(): number;
}

const trie = (a: readonly number[]): number[] => [...a].sort((x, y) => x - y);

export function journalDuHasard(db: PGlite, table: "main_parties" | "main_matchs", id: number): JournalDuHasard {
  let graines: number[] = [], melanges: MelangeDuServeur[] = [], lus = 2;
  return {
    async relire() {
      const r = (await db.query<{ g: number[]; m: MelangeDuServeur[] }>(
        `select graines::integer[] as g, melanges as m from internal.${table} where id = $1`, [id])).rows[0]!;
      graines = r.g;
      melanges = r.m;
    },
    pioches() {
      const [a, b] = melanges;
      expect(a).toMatchObject({ manche: 0, camp: 0 });
      expect(b).toMatchObject({ manche: 0, camp: 1 });
      return [a!.pioche, b!.pioche];
    },
    graine(n) {
      const g = graines[n - 1];
      expect(g, `graine de la manche ${n}`).toBeTypeOf("number");
      return g!;
    },
    melangeur: (camp, defausse) => {
      const e = melanges[lus++];
      expect(e, "une défausse mélangée par le serveur").toBeDefined();
      expect(e!.camp).toBe(camp);
      expect(trie(e!.pioche)).toEqual(trie(defausse));
      return e!.pioche;
    },
    restants: () => melanges.length - lus,
  };
}

/** Un paquet modeste de la machine : 4 cartes par emplacement, dans l'ordre, chacune prise dans la réserve modeste. */
export function estUnPaquetModeste(ids: readonly string[]): boolean {
  const cartes = cartesDuPaquet(ids);
  if (cartes.length !== 20) return false;
  return RESERVE_MODESTE.every((reserve, s) => {
    const restes = reserve.map((c) => c.id);
    return cartes.slice(4 * s, 4 * s + 4).every((c) => {
      const i = restes.indexOf(c.id);
      if (i < 0) return false;
      restes.splice(i, 1);
      return true;
    });
  });
}
