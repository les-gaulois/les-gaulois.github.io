import { describe, expect, it } from "vitest";
import { checkFails, checkSentence, isSalonWaiting, parseDiscordSalons, phraseAvantDebranchement, phraseDebranche, phraseSansReglage, ROBOT_SALON_TEXTS, testSentence, type RobotCheck } from "../../src/lib/compte/discord-salons";

const NOW = "2026-11-11T16:00:00.000Z";
const when = (iso: string) => `[${iso}]`;
const NEWS = ROBOT_SALON_TEXTS[0]!;
const STAFF = ROBOT_SALON_TEXTS[1]!;
const answer = (salons: unknown[]) => ({ ok: true, now: NOW, salons });
const unset = (salon: string, check: unknown = null) => ({ salon, set: false, updated_at: null, updated_by: null, last: null, check });

describe("parseDiscordSalons", () => {
  it("relit les deux salons, réglés ou non, avec l'essai et le contrôle du robot", () => {
    const parsed = parseDiscordSalons(
      answer([
        {
          salon: "nouvelles",
          set: true,
          updated_at: "2026-11-11T15:00:00.000Z",
          updated_by: "Jod",
          last: { kind: "test", at: "2026-11-11T15:59:30.000Z", failed: false, answered: false, status: null, timed_out: false, error: null },
          check: null,
        },
        unset("encadrement", { at: "2026-11-11T14:53:00.000Z", source: "secret", status: 404, name: null }),
      ]),
    );
    expect(parsed).toEqual([
      { id: "nouvelles", set: true, updatedAt: "2026-11-11T15:00:00.000Z", updatedBy: "Jod", last: { kind: "test", at: "2026-11-11T15:59:30.000Z", outcome: { state: "waiting" } }, check: null },
      { id: "encadrement", set: false, updatedAt: null, updatedBy: null, last: null, check: { at: "2026-11-11T14:53:00.000Z", source: "secret", status: 404, name: null } },
    ]);
    expect(isSalonWaiting(parsed)).toBe(true);
  });
  it("lit la réponse de Discord à l'essai, et l'oublie au bout de six heures", () => {
    const row = (at: string, extra: Record<string, unknown>) => parseDiscordSalons(answer([{ salon: "nouvelles", set: true, updated_at: at, updated_by: null, last: { kind: "test", at, ...extra }, check: null }, unset("encadrement")]))?.[0]?.last?.outcome;
    expect(row("2026-11-11T15:50:00.000Z", { answered: true, status: 204 })).toEqual({ state: "accepted" });
    expect(row("2026-11-11T15:50:00.000Z", { answered: true, status: 404 })).toEqual({ state: "refused", status: 404 });
    expect(row("2026-11-11T15:50:00.000Z", { failed: true, error: "panne" })).toEqual({ state: "unsent", detail: "panne" });
    expect(row("2026-11-11T09:00:00.000Z", { answered: false })).toEqual({ state: "forgotten" });
  });
  it("une réponse illisible ne devient pas un réglage", () => {
    expect(parseDiscordSalons(null)).toBeNull();
    expect(parseDiscordSalons({ ok: true, now: NOW })).toBeNull();
    expect(parseDiscordSalons(answer([unset("nouvelles")]))).toBeNull();
    expect(parseDiscordSalons({ ok: true, now: "hier", salons: [unset("nouvelles"), unset("encadrement")] })).toBeNull();
  });
  it("un contrôle mal formé n'est pas montré, et un statut inconnu n'est pas une réussite", () => {
    const check = (raw: unknown) => parseDiscordSalons(answer([unset("nouvelles", raw), unset("encadrement")]))?.[0]?.check;
    expect(check({ at: NOW, source: "ailleurs", status: 200 })).toBeNull();
    expect(check({ at: NOW, source: "secret", status: 9999, name: "  " })).toEqual({ at: NOW, source: "secret", status: null, name: null });
  });
});

describe("les phrases", () => {
  const check = (over: Partial<RobotCheck>): RobotCheck => ({ at: NOW, source: "direction", status: 200, name: "Le Gaulois", ...over });
  it("disent ce qu'a répondu Discord au contrôle du robot, et d'où venait le lien", () => {
    expect(checkSentence(check({}), NEWS, when)).toBe(`Contrôle du robot, le [${NOW}] : le webhook « Le Gaulois » répond.`);
    expect(checkSentence(check({ source: "secret", status: 404, name: null }), NEWS, when)).toBe(
      `Contrôle du robot, le [${NOW}] (lien du secret GitHub) : Discord ne connaît pas ce lien : le webhook a sans doute été supprimé. Collez le lien d'un nouveau webhook.`,
    );
    expect(checkSentence(check({ source: "none", status: null }), STAFF, when)).toBe(`Contrôle du robot, le [${NOW}] : aucun lien, ni ici ni dans le secret GitHub DISCORD_WEBHOOK_ENCADREMENT. Rien ne part dans ce salon.`);
    expect(checkSentence(check({ status: 0 }), NEWS, when)).toBe(`Contrôle du robot, le [${NOW}] : Discord n'a pas répondu.`);
    expect(checkSentence(check({ status: null }), NEWS, when)).toContain("n'a pas la forme d'un webhook");
    // Le contrôle ne poste rien : un refus n'a rien à voir avec un salon de type forum.
    expect(checkSentence(check({ status: 400 }), NEWS, when)).toBe(`Contrôle du robot, le [${NOW}] : Discord refuse ce lien (erreur 400). Collez le lien d'un nouveau webhook.`);
    expect(checkSentence(check({ status: 403 }), NEWS, when)).not.toContain("forum");
  });
  it("mettent en avant un lien que Discord ne connaît pas, pas une panne passagère ni un salon sans lien", () => {
    expect(checkFails(check({ status: 404 }))).toBe(true);
    expect(checkFails(check({ status: null }))).toBe(true);
    expect(checkFails(check({ status: 503 }))).toBe(false);
    expect(checkFails(check({ status: 0 }))).toBe(false);
    expect(checkFails(check({ source: "none", status: null }))).toBe(false);
    expect(checkFails(null)).toBe(false);
  });
  it("disent l'essai comme pour les appels", () => {
    expect(testSentence({ kind: "test", at: NOW, outcome: { state: "accepted" } }, when)).toBe(`Dernier envoi : l'essai, le [${NOW}]. Discord a accepté l'essai : il est dans le salon.`);
  });
});

describe("le salon des victoires", () => {
  const WINS = ROBOT_SALON_TEXTS.find((t) => t.id === "victoires")!;
  it("vient après les deux autres, avec son secret de secours", () => {
    expect(ROBOT_SALON_TEXTS.map((t) => t.id)).toEqual(["nouvelles", "encadrement", "victoires", "alliance", "achats", "duels", "casino", "marche", "defaites", "suivi"]);
    expect(WINS.secret).toBe("DISCORD_WEBHOOK_VICTOIRES");
  });
  it("un serveur sans sa migration ne le rend pas : la page montre les deux autres, sans erreur", () => {
    expect(parseDiscordSalons(answer([unset("nouvelles"), unset("encadrement")]))?.map((s) => s.id)).toEqual(["nouvelles", "encadrement"]);
  });
  it("avec sa migration, il se relit comme les autres", () => {
    const parsed = parseDiscordSalons(answer([unset("nouvelles"), unset("encadrement"), unset("victoires", { at: NOW, source: "none", status: null, name: null })]));
    expect(parsed?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires"]);
    expect(checkSentence(parsed![2]!.check!, WINS, when)).toBe(`Contrôle du robot, le [${NOW}] : aucun lien, ni ici ni dans le secret GitHub DISCORD_WEBHOOK_VICTOIRES. Rien ne part dans ce salon.`);
  });
  it("les deux premiers restent obligatoires : sans eux, la réponse est illisible", () => {
    expect(parseDiscordSalons(answer([unset("nouvelles"), unset("victoires")]))).toBeNull();
  });
});

describe("le salon de l'alliance", () => {
  const ALLIANCE = ROBOT_SALON_TEXTS.find((t) => t.id === "alliance")!;
  it("vient après les victoires, sans secret GitHub : c'est le serveur qui y poste", () => {
    expect(ROBOT_SALON_TEXTS.findIndex((t) => t.id === "alliance")).toBe(ROBOT_SALON_TEXTS.findIndex((t) => t.id === "victoires") + 1);
    expect(ALLIANCE.secret).toBeNull();
    expect(ALLIANCE.optional).toBe(true);
  });
  it("un serveur sans sa migration ne le rend pas ; avec elle, il se relit comme les autres", () => {
    expect(parseDiscordSalons(answer([unset("nouvelles"), unset("encadrement"), unset("victoires")]))?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires"]);
    const parsed = parseDiscordSalons(answer([unset("nouvelles"), unset("encadrement"), unset("victoires"), unset("alliance")]));
    expect(parsed?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires", "alliance"]);
  });
  it("sans lien, la phrase ne parle d'aucun secret", () => {
    expect(checkSentence({ at: NOW, source: "none", status: null, name: null }, ALLIANCE, when)).toBe(`Contrôle du robot, le [${NOW}] : aucun lien. Rien ne part dans ce salon.`);
  });
});

describe("le salon des achats du village", () => {
  const ACHATS = ROBOT_SALON_TEXTS.find((t) => t.id === "achats")!;
  const NEWS_TEXT = ROBOT_SALON_TEXTS.find((t) => t.id === "nouvelles")!;
  const STAFF_TEXT = ROBOT_SALON_TEXTS.find((t) => t.id === "encadrement")!;
  const ALLIANCE = ROBOT_SALON_TEXTS.find((t) => t.id === "alliance")!;
  it("vient après l'alliance, sans secret à lui, et suit le salon des nouvelles sans lien ici", () => {
    expect(ROBOT_SALON_TEXTS.findIndex((t) => t.id === "achats")).toBe(ROBOT_SALON_TEXTS.findIndex((t) => t.id === "alliance") + 1);
    expect(ACHATS.secret).toBeNull();
    expect(ACHATS.optional).toBe(true);
    expect(phraseSansReglage(ACHATS)).toBe("Sans lien ici, les achats partent dans le salon des nouvelles.");
    expect(phraseDebranche(ACHATS)).toBe("Salon débranché. Sans lien ici, les achats partent dans le salon des nouvelles.");
    expect(phraseAvantDebranchement(ACHATS)).toBe("Une fois débranché, les achats partent dans le salon des nouvelles.");
    expect(NEWS_TEXT.intro).toContain("les achats du village tant que leur salon n'est pas branché");
  });
  it("les phrases des autres salons ne changent pas", () => {
    expect(phraseSansReglage(NEWS_TEXT)).toBe("Le robot prend le secret GitHub DISCORD_WEBHOOK_GAZETTE, s'il existe.");
    expect(phraseSansReglage(STAFF_TEXT)).toBe(`Le robot prend le secret GitHub DISCORD_WEBHOOK_ENCADREMENT, s'il existe. ${STAFF_TEXT.secretNote}`);
    expect(phraseSansReglage(ALLIANCE)).toBe("Rien ne part dans ce salon tant qu'il n'est pas branché ici.");
    expect(phraseDebranche(NEWS_TEXT)).toBe("Salon débranché. Le robot reprend le secret GitHub DISCORD_WEBHOOK_GAZETTE, s'il existe.");
    expect(phraseDebranche(ALLIANCE)).toBe("Salon débranché. Plus rien n'y part.");
    expect(phraseAvantDebranchement(NEWS_TEXT)).toBe("Le robot reprendra le secret GitHub DISCORD_WEBHOOK_GAZETTE s'il existe ; sinon, plus rien ne partira dans ce salon.");
    expect(phraseAvantDebranchement(ALLIANCE)).toBe("Plus rien ne partira dans ce salon.");
  });
  it("un serveur sans sa migration ne le rend pas ; avec elle, il se relit comme les autres", () => {
    const quatre = [unset("nouvelles"), unset("encadrement"), unset("victoires"), unset("alliance")];
    expect(parseDiscordSalons(answer(quatre))?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires", "alliance"]);
    expect(parseDiscordSalons(answer([...quatre, unset("achats")]))?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires", "alliance", "achats"]);
  });
});

describe("le salon des duels", () => {
  const DUELS = ROBOT_SALON_TEXTS.find((t) => t.id === "duels")!;
  it("vient avant le casino, sans secret à lui, et suit le salon des achats sans lien ici", () => {
    expect(ROBOT_SALON_TEXTS.at(-5)?.id).toBe("duels");
    expect(DUELS.secret).toBeNull();
    expect(DUELS.optional).toBe(true);
    expect(phraseSansReglage(DUELS)).toBe("Sans lien ici, les duels partent dans le salon des achats du village, ou dans celui des nouvelles s'il n'est pas branché.");
    expect(phraseAvantDebranchement(DUELS)).toBe("Une fois débranché, les duels partent dans le salon des achats du village, ou dans celui des nouvelles s'il n'est pas branché.");
    expect(DUELS.intro).toContain("pseudos publics seulement, sans aucun solde");
  });
  it("un serveur sans sa migration ne le rend pas ; avec elle, il se relit comme les autres", () => {
    const cinq = [unset("nouvelles"), unset("encadrement"), unset("victoires"), unset("alliance"), unset("achats")];
    expect(parseDiscordSalons(answer(cinq))?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires", "alliance", "achats"]);
    expect(parseDiscordSalons(answer([...cinq, unset("duels")]))?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires", "alliance", "achats", "duels"]);
  });
});

describe("le salon du casino", () => {
  const CASINO = ROBOT_SALON_TEXTS.find((t) => t.id === "casino")!;
  it("vient avant le marché, sans secret à lui, et suit le salon des achats sans lien ici", () => {
    expect(ROBOT_SALON_TEXTS.at(-4)?.id).toBe("casino");
    expect(CASINO.secret).toBeNull();
    expect(CASINO.optional).toBe(true);
    expect(phraseSansReglage(CASINO)).toBe("Sans lien ici, les gains du casino partent dans le salon des achats du village, ou dans celui des nouvelles s'il n'est pas branché.");
    expect(CASINO.intro).toContain("1 000 statères ou plus");
    expect(CASINO.intro).toContain("sans aucun solde");
  });
  it("un serveur sans sa migration ne le rend pas ; avec elle, il se relit comme les autres", () => {
    const six = [unset("nouvelles"), unset("encadrement"), unset("victoires"), unset("alliance"), unset("achats"), unset("duels")];
    expect(parseDiscordSalons(answer(six))?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires", "alliance", "achats", "duels"]);
    expect(parseDiscordSalons(answer([...six, unset("casino")]))?.map((s) => s.id)).toEqual(["nouvelles", "encadrement", "victoires", "alliance", "achats", "duels", "casino"]);
  });
});

describe("le salon du marché", () => {
  const MARCHE = ROBOT_SALON_TEXTS.find((t) => t.id === "marche")!;
  it("n'a pas de secret à lui, et suit le salon des achats sans lien ici", () => {
    expect(ROBOT_SALON_TEXTS.at(-3)?.id).toBe("marche");
    expect(MARCHE.secret).toBeNull();
    expect(MARCHE.optional).toBe(true);
    expect(phraseSansReglage(MARCHE)).toBe("Sans lien ici, les offres et demandes du marché partent dans le salon des achats du village, ou dans celui des nouvelles s'il n'est pas branché.");
  });
  it("un serveur sans sa migration ne le rend pas ; avec elle, il se relit comme les autres", () => {
    const sept = ["nouvelles", "encadrement", "victoires", "alliance", "achats", "duels", "casino"] as const;
    expect(parseDiscordSalons(answer(sept.map((s) => unset(s))))?.map((s) => s.id)).toEqual([...sept]);
    expect(parseDiscordSalons(answer([...sept.map((s) => unset(s)), unset("marche")]))?.map((s) => s.id)).toEqual([...sept, "marche"]);
  });
});

describe("le salon des défaites", () => {
  const DEFAITES = ROBOT_SALON_TEXTS.find((t) => t.id === "defaites")!;
  it("est privé : ni secret ni salon de repli, rien ne part sans lien ici", () => {
    expect(DEFAITES.secret).toBeNull();
    expect(DEFAITES.repli).toBeUndefined();
    expect(DEFAITES.optional).toBe(true);
    expect(phraseSansReglage(DEFAITES)).toBe("Rien ne part dans ce salon tant qu'il n'est pas branché ici.");
    expect(DEFAITES.intro).toContain("salon privé");
  });
});

describe("le salon du suivi des joueurs", () => {
  const SUIVI = ROBOT_SALON_TEXTS.find((t) => t.id === "suivi")!;
  it("est privé : ni secret ni salon de repli, rien ne part sans lien ici", () => {
    expect(SUIVI.secret).toBeNull();
    expect(SUIVI.repli).toBeUndefined();
    expect(SUIVI.optional).toBe(true);
    expect(SUIVI.intro).toContain("salon privé");
  });
});
