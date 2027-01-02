import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { derniereAnnonce, oplInteraction, oplTic } from "../../supabase/functions/code-discord/opl";
import { lireLeClic } from "../../supabase/functions/code-discord/reponses";
import { baseDeTest } from "./banc-pglite";
import { banc, clic, numero, ROBOT, rpcDe } from "./robot-banc";

/** Le panneau des tournois OPL : la dernière annonce, et un message privé à qui l'a demandé, sur un vrai Postgres. */
const OPL = numero(1);
const [JOD, LINGON] = [numero(10), numero(11)];
const message = (n: number, plus = {}) => ({ id: numero(n), author: { id: numero(99) }, ...plus });

it("une annonce : un webhook, tout le monde ou un rôle ; jamais un bavardage ni notre robot", () => {
  expect(derniereAnnonce([message(9), message(8, { webhook_id: numero(5) }), message(7, { mention_everyone: true })], ROBOT)).toBe(numero(8));
  expect(derniereAnnonce([{ id: numero(9), author: { id: ROBOT }, mention_everyone: true }, message(6, { mention_roles: [numero(4)] })], ROBOT)).toBe(numero(6));
  expect(derniereAnnonce([message(9)], ROBOT)).toBeNull();
});

describe("me prévenir", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await baseDeTest();
    await rpcDe(db)("salons_lieux_noter", { p_lieux: { opl: OPL } });
  }, 60_000);

  it("chaque annonce part une seule fois, à ceux qui l'attendent encore", async () => {
    let salon = [message(20, { mention_everyone: true })];
    const b = banc(rpcDe(db), { discord: (methode, chemin) => (methode === "GET" && chemin.startsWith(`/channels/${OPL}/messages`) ? { status: 200, body: salon } : undefined) });
    const cliquer = async (joueur: string, bouton: string): Promise<void> => {
      oplInteraction(lireLeClic(clic(joueur, bouton)), b.maintenant(), b.deps);
      await b.fini();
    };
    const prives = (): string[] => b.appels.splice(0).filter((a) => a.chemin === "/users/@me/channels").map((a) => String(a.body["recipient_id"]));
    await oplTic(b.deps);
    // Personne n'attend : le robot ne lit même pas le salon.
    expect(b.appels.splice(0)).toEqual([]);
    await cliquer(JOD, "opl:prevenir");
    await cliquer(LINGON, "opl:prevenir");
    expect(b.derniere()).toContain("même si ce salon est caché");
    // L'annonce d'avant leur demande n'est qu'un point de départ.
    await oplTic(b.deps);
    expect(prives()).toEqual([]);
    salon = [message(21, { webhook_id: numero(5) }), ...salon];
    await oplTic(b.deps);
    expect(prives().sort()).toEqual([JOD, LINGON]);
    await oplTic(b.deps);
    expect(prives()).toEqual([]);
    await cliquer(LINGON, "opl:enlever");
    salon = [message(22, { mention_everyone: true }), ...salon];
    await oplTic(b.deps);
    expect(prives()).toEqual([JOD]);
  });

  it("« Dernière annonce » y mène, ou dit qu'il n'y en a pas", async () => {
    let salon: unknown[] = [message(30, { mention_everyone: true })];
    const b = banc(rpcDe(db), { discord: (methode, chemin) => (methode === "GET" && chemin.startsWith(`/channels/${OPL}/messages`) ? { status: 200, body: salon } : undefined) });
    for (const voulu of [`/${OPL}/${numero(30)}`, "Pas d'annonce récente"]) {
      oplInteraction(lireLeClic(clic(JOD, "opl:annonce")), b.maintenant(), b.deps);
      await b.fini();
      expect(b.derniere()).toContain(voulu);
      salon = [];
    }
  });
});
