// La peinture de guède (29 novembre 2026) : un visage gratuit de plus, que le serveur accepte grâce à sa migration, et qui
// ne cache jamais les yeux, quelle que soit leur forme.
import { describe, expect, it } from "vitest";
import { casesDuGaulois, OBJETS, TENUE_DE_DEPART, type Tenue } from "../../supabase/functions/code-discord/gaulois";
import { baseDeTest } from "./banc-pglite";

const MIGRATION = "20261129015500_peinture_de_guede.sql";
const PEINTE: Tenue = { ...TENUE_DE_DEPART, cicatrice: "peinture-guede" };

describe("la peinture de guède", () => {
  it("est un visage gratuit de la place « cicatrice »", () => {
    expect(OBJETS.cicatrice["peinture-guede"]).toMatchObject({ nom: "Peinture de guède", rarete: null, gratuit: true });
  });

  it("laisse voir chaque forme d'yeux : aucune case des yeux n'est repeinte", () => {
    for (const yeux of Object.keys(OBJETS.yeux)) {
      const sans = casesDuGaulois({ ...TENUE_DE_DEPART, yeux, barbe: "aucune", cheveux: "aucun" }, { seulement: ["yeux"] });
      const avec = casesDuGaulois({ ...PEINTE, yeux, barbe: "aucune", cheveux: "aucun" });
      sans.forEach((c, i) => {
        if (c) expect(avec[i], `${yeux}, case ${i}`).toBe(c);
      });
    }
  });

  it("est acceptée par le serveur avec sa migration, et refusée sans elle", async () => {
    const valide = async (sauf: readonly string[]): Promise<boolean> => {
      const db = await baseDeTest({ sauf });
      const r = await db.query<{ ok: boolean }>("select internal.gaulois_tenue_valide($1::jsonb) as ok", [JSON.stringify(PEINTE)]);
      return r.rows[0]!.ok;
    };
    expect(await valide([])).toBe(true);
    expect(await valide([MIGRATION])).toBe(false);
  }, 60_000);
});
