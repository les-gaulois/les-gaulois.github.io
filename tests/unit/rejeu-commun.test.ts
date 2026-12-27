import { afterEach, describe, expect, it, vi } from "vitest";
import { lireFichierDuJeu, passagere } from "../../scripts/rejeu-commun";

/** Répond dans l'ordre : un code HTTP, ou une coupure du réseau. Au-delà, le fichier. */
const serveur = (...pannes: (number | "coupure")[]) => {
  const appels = vi.fn(async () => {
    const panne = pannes.shift();
    if (panne === "coupure") throw new TypeError("fetch failed");
    return panne ? new Response("", { status: panne }) : new Response("la carte");
  });
  vi.stubGlobal("fetch", appels);
  return appels;
};
const lire = (attendre = vi.fn(async () => {}), max = 100) => lireFichierDuJeu("https://exemple.test/carte", max, attendre);

afterEach(() => vi.unstubAllGlobals());

describe("lireFichierDuJeu", () => {
  it("relit un fichier après une panne passagère, en attendant de plus en plus", async () => {
    const appels = serveur(503, "coupure", 429);
    const attentes: number[] = [];
    const attendre = vi.fn(async (ms?: number) => void attentes.push(ms!));
    expect((await lire(attendre)).toString()).toBe("la carte");
    expect(appels).toHaveBeenCalledTimes(4);
    expect(attentes).toEqual([2_000, 6_000, 15_000]);
  });
  it("abandonne une panne qui dure, en la disant passagère : la partie repassera", async () => {
    const appels = serveur(503, 503, 503, 503, 503);
    const e = await lire().catch((erreur: unknown) => erreur);
    expect(e).toMatchObject({ message: "HTTP 503" });
    expect(passagere(e)).toBe(true);
    expect(appels).toHaveBeenCalledTimes(4);
  });
  it("ne relit pas un fichier absent, refusé ou trop lourd", async () => {
    for (const status of [404, 403]) {
      const appels = serveur(status);
      const e = await lire().catch((erreur: unknown) => erreur);
      expect(passagere(e)).toBe(false);
      expect(appels).toHaveBeenCalledTimes(1);
    }
    const appels = serveur();
    expect(passagere(await lire(undefined, 3).catch((erreur: unknown) => erreur))).toBe(false);
    expect(appels).toHaveBeenCalledTimes(1);
  });
});
