import { describe, expect, it } from "vitest";
import { controlerLesRoles, PANEL_ROLES, permissionBits, ROLE_AUDIT_REASON, ROLE_MESSAGES, rolesInteraction, roleSetup, setupLines } from "../../supabase/functions/code-discord/roles";
import { lireLeClic } from "../../supabase/functions/code-discord/reponses";
import { banc, clic, numero, ROBOT, SERVEUR } from "./robot-banc";

/** Le panneau des rôles du Discord (`roles.ts`, docs/direction/21-4-les-panneaux-des-salons.md). */
const GUILD = SERVEUR;
const BOT_ROLE = numero(90);
const JOUEUR = numero(7);
const bit = (n: number): bigint => 1n << BigInt(n);
const rights = (...bits: number[]): string => bits.reduce((t, n) => t | bit(n), 0n).toString();
const MANAGE_ROLES = rights(28);
const ROLE = Object.fromEntries(PANEL_ROLES.map((r) => [r.key, r.id])) as Record<"rassemblement" | "giveaway" | "tournois" | "membre", string>;
const guildRoles = (over: Record<string, Record<string, unknown>> = {}) =>
  [
    { id: GUILD, position: 0, permissions: "0", managed: false },
    { id: ROLE.membre, position: 1, permissions: "0", managed: false },
    { id: ROLE.rassemblement, position: 2, permissions: "0", managed: false },
    { id: ROLE.giveaway, position: 3, permissions: "0", managed: false },
    { id: ROLE.tournois, position: 4, permissions: "0", managed: false },
    { id: BOT_ROLE, position: 5, permissions: MANAGE_ROLES, managed: true },
  ].map((role) => ({ ...role, ...over[role.id] }));

const sansBase = async () => null;
type Discord = NonNullable<Parameters<typeof banc>[1]>["discord"];
const monde = (discord?: Discord) => banc(sansBase, discord ? { discord } : {});
/** Un clic, et ce que le joueur lit à la fin. */
async function cliquer(w: ReturnType<typeof monde>, id: string, roles: string[] = [], o: { guilde?: string; retard?: number; application?: string } = {}) {
  const c = { ...clic(JOUEUR, id, { roles }), ...(o.guilde ? { guild_id: o.guilde } : {}), ...(o.application ? { application_id: o.application } : {}) };
  const r = (await rolesInteraction(lireLeClic(c), w.maintenant() - (o.retard ?? 0), w.deps).json()) as { type: number; data?: { content?: string } };
  await w.fini();
  return { type: r.type, tout: r.data?.content ?? null, lu: w.derniere() };
}

describe("les rôles du panneau", () => {
  it("sont ceux que le pilote a donnés", () => {
    expect(PANEL_ROLES.map((role) => [role.key, role.id, role.label])).toEqual([
      ["rassemblement", "1353811132766224414", "Rassemblement"],
      ["giveaway", "1358882521986629793", "Giveaway"],
      ["tournois", "1516822966845968507", "Tournois"],
      ["membre", "1350921119871402166", "Membre GAL"],
    ]);
  });
  it("lit les droits de Discord écrits en chiffres, rien d'autre", () => {
    expect(permissionBits("268435456")).toBe(bit(28));
    for (const bad of [undefined, null, 8, "", "-1", "8n", "1".repeat(31)]) expect(permissionBits(bad), String(bad)).toBe(0n);
  });
});

describe("un clic sur un rôle", () => {
  it("le donne à qui ne l'a pas, le retire à qui l'a, et redit ceux qui restent", async () => {
    const w = monde();
    const pris = await cliquer(w, "roles:tournois", [ROLE.giveaway, numero(5)]);
    expect(pris.type).toBe(5);
    expect(w.appels).toEqual([{ methode: "PUT", chemin: `/guilds/${GUILD}/members/${JOUEUR}/roles/${ROLE.tournois}`, body: {}, fichiers: [] }]);
    expect(pris.lu).toContain(`Tes rôles : <@&${ROLE.giveaway}> <@&${ROLE.tournois}>`);
    expect(pris.lu).toContain("roles:tournois:0");
    const rendu = await cliquer(w, "roles:giveaway", [ROLE.giveaway]);
    expect(w.appels[1]?.methode).toBe("DELETE");
    expect(rendu.lu).toContain("Tes rôles : aucun");
    expect(rendu.lu).toContain("roles:giveaway:1");
    expect(ROLE_AUDIT_REASON).toContain("clic du membre");
  });
  it("« Enlever » et « Remettre » disent ce qu'ils veulent : deux clics ne se défont pas, et la réponse change sur place", async () => {
    const w = monde();
    for (let i = 0; i < 2; i++) expect((await cliquer(w, "roles:membre:0", [])).type).toBe(6);
    expect(w.appels.map((a) => a.methode)).toEqual(["DELETE", "DELETE"]);
    await cliquer(w, "roles:membre:1", [ROLE.membre]);
    expect(w.appels[2]?.methode).toBe("PUT");
  });
  it("ne change rien ailleurs que sur le serveur du clan, trop tard, sans son jeton, ou pour un autre rôle", async () => {
    const w = monde();
    expect((await cliquer(w, "roles:tournois", [], { guilde: numero(99) })).tout).toBe(ROLE_MESSAGES.wrongPlace);
    expect((await cliquer(w, "roles:tournois", [], { retard: 4 })).tout).toBe(ROLE_MESSAGES.late);
    expect((await cliquer(w, "roles:tournois", [], { application: numero(3) })).tout).toBe(ROLE_MESSAGES.wrongBot);
    for (const faux of ["roles:mes-roles", "roles:capitaine", "roles:tournois:2", `roles:${ROLE.tournois}`]) expect((await cliquer(w, faux)).tout, faux).toBe(ROLE_MESSAGES.oldButton);
    expect((await rolesInteraction(lireLeClic(clic(JOUEUR, "roles:tournois")), w.maintenant(), { ...w.deps, botId: "" }).json()).data.content).toBe(ROLE_MESSAGES.notReady);
    expect(rolesInteraction(null, w.maintenant(), w.deps).status).toBe(200);
    expect(w.appels).toEqual([]);
    expect(ROBOT).not.toBe("");
  });
  it("dit pourquoi Discord refuse, et le note au journal sans le numéro du joueur", async () => {
    const refus = [
      [{ status: 403, body: { code: 50013 } }, ROLE_MESSAGES.noRight(ROLE.tournois)],
      [{ status: 401 }, ROLE_MESSAGES.badToken],
      [{ status: 404, body: { code: 10011 } }, ROLE_MESSAGES.unknownRole],
      [{ status: 429 }, ROLE_MESSAGES.busy],
      [{ status: 500 }, ROLE_MESSAGES.down],
    ] as const;
    for (const [reponse, phrase] of refus) {
      const w = monde(() => reponse);
      expect((await cliquer(w, "roles:tournois")).lu).toContain(JSON.stringify(phrase).slice(1, -1));
      expect(w.journal.join()).toContain(String(reponse.status));
      expect(w.journal.join()).not.toContain(JOUEUR);
    }
  });
});

describe("le contrôle des droits du robot sur les rôles", () => {
  it("tout est prêt : « Gérer les rôles », et un rôle plus haut que ceux du panneau", () => {
    expect(roleSetup(guildRoles(), [BOT_ROLE], GUILD)).toEqual({ manageRoles: true, tooHigh: [], missing: [] });
    expect(setupLines({ manageRoles: true, tooHigh: [], missing: [] })).toEqual([ROLE_MESSAGES.ready]);
  });

  it("sans « Gérer les rôles » le robot ne peut rien ; le droit vient aussi du rôle de tout le monde, ou de l'administration", () => {
    const setup = roleSetup(guildRoles({ [BOT_ROLE]: { permissions: rights(10, 11) } }), [BOT_ROLE], GUILD);
    expect(setup?.manageRoles).toBe(false);
    expect(setupLines(setup)).toEqual([ROLE_MESSAGES.setupManage]);
    expect(roleSetup(guildRoles({ [GUILD]: { permissions: MANAGE_ROLES }, [BOT_ROLE]: { permissions: "0" } }), [BOT_ROLE], GUILD)?.manageRoles).toBe(true);
    expect(roleSetup(guildRoles({ [BOT_ROLE]: { permissions: rights(3) } }), [BOT_ROLE], GUILD)?.manageRoles).toBe(true);
  });

  it("un rôle du panneau à la hauteur du robot ou au-dessus ne se donne pas, même par un administrateur", () => {
    const roles = guildRoles({ [BOT_ROLE]: { permissions: rights(3), position: 3 } });
    expect(roleSetup(roles, [BOT_ROLE], GUILD)?.tooHigh).toEqual([ROLE.giveaway, ROLE.tournois]);
    // Un robot sans rôle à lui est tout en bas.
    expect(roleSetup(guildRoles(), [], GUILD)?.tooHigh).toEqual([ROLE.rassemblement, ROLE.giveaway, ROLE.tournois, ROLE.membre]);
  });

  it("un rôle absent du serveur ou tenu par une intégration est nommé", () => {
    const roles = guildRoles({ [ROLE.giveaway]: { managed: true } }).filter((role) => role.id !== ROLE.membre);
    const setup = roleSetup(roles, [BOT_ROLE], GUILD);
    expect(setup?.missing).toEqual([ROLE.giveaway, ROLE.membre]);
    expect(setupLines(setup)).toEqual([ROLE_MESSAGES.setupMissing(["Giveaway", "Membre GAL"])]);
  });

  it("une liste illisible ne se contrôle pas", () => {
    expect(roleSetup(null, [BOT_ROLE], GUILD)).toBeNull();
    expect(roleSetup(guildRoles(), "pas une liste", GUILD)).toBeNull();
    expect(setupLines(null)).toEqual([ROLE_MESSAGES.setupUnknown]);
  });
});

describe("ce que /panneau ajoute", () => {
  it("lit les rôles du serveur et ceux du robot", async () => {
    const w = monde((_m, chemin) => (chemin.endsWith("/roles") ? { status: 200, body: guildRoles() } : { status: 200, body: { roles: [BOT_ROLE] } }));
    expect(await controlerLesRoles(w.deps)).toEqual([ROLE_MESSAGES.ready]);
    expect(await controlerLesRoles(monde(() => ({ status: 500 })).deps)).toEqual([ROLE_MESSAGES.setupUnknown]);
  });
});
