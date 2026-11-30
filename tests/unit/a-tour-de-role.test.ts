import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  VERROU_PERIME_MS,
  citer,
  prendreLeVerrou,
  rendreLeVerrou,
  verrouAbandonne,
  type Verrou,
} from "../../scripts/a-tour-de-role";

const maintenant = 1_000_000_000;
const verrou = (pid: number, depuis = maintenant): Verrou => ({ pid, commande: "npm run build", dossier: "x", depuis });

describe("à tour de rôle", () => {
  let dossier: string;
  let chemin: string;
  beforeEach(() => {
    dossier = mkdtempSync(join(tmpdir(), "a-tour-"));
    chemin = join(dossier, "verrou.lock");
  });
  afterEach(() => rmSync(dossier, { recursive: true, force: true }));

  it("tient pour abandonné un verrou illisible, trop vieux ou dont le processus est mort", () => {
    const vivant = () => true;
    expect(verrouAbandonne(null, maintenant, vivant)).toBe(true);
    expect(verrouAbandonne(verrou(1, maintenant - VERROU_PERIME_MS - 1), maintenant, vivant)).toBe(true);
    expect(verrouAbandonne(verrou(1), maintenant, () => false)).toBe(true);
    expect(verrouAbandonne(verrou(1), maintenant, vivant)).toBe(false);
  });

  it("laisse passer un seul calcul à la fois", () => {
    expect(prendreLeVerrou(chemin, verrou(11), () => true)).toEqual({ pris: true });
    const second = prendreLeVerrou(chemin, verrou(22), () => true);
    expect(second.pris).toBe(false);
    if (!second.pris) expect(second.tenu.pid).toBe(11);
  });

  it("reprend le verrou d'un processus mort", () => {
    writeFileSync(chemin, JSON.stringify(verrou(11)));
    expect(prendreLeVerrou(chemin, verrou(22), (pid) => pid !== 11)).toEqual({ pris: true });
    expect(JSON.parse(readFileSync(chemin, "utf8")).pid).toBe(22);
  });

  it("ne rend que son propre verrou", () => {
    writeFileSync(chemin, JSON.stringify(verrou(11)));
    rendreLeVerrou(chemin, 22);
    expect(existsSync(chemin)).toBe(true);
    rendreLeVerrou(chemin, 11);
    expect(existsSync(chemin)).toBe(false);
  });

  it("garde ensemble un argument qui contient des espaces", () => {
    expect(citer("--project=desktop")).toBe("--project=desktop");
    expect(citer("tests/e2e/site.spec.ts")).toBe("tests/e2e/site.spec.ts");
    expect(citer("nom du test")).toBe('"nom du test"');
  });
});
