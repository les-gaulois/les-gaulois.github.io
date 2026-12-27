/** Les dossiers du suivi des joueurs dans la fonction `code-discord` (`suivi.ts`) : la porte du robot, le message et ses boutons. */
import { describe, expect, it } from "vitest";
import type { Deps, DiscordCall, DiscordReply } from "../../supabase/functions/code-discord/index";
import { boutonsDuDossier, brut, lireDossier, messagePrive, motsDuDossier, roleDeLEquipe, SUIVI_MESSAGES, suiviBilan, suiviDossier, suiviInteraction, type DossierSuivi, type Presence } from "../../supabase/functions/code-discord/suivi";

const [GUILD, APP, SALON, MESSAGE, STAFF, JOUEUR, ROLE, PRIVE] = ["987654321098765432", "222233334444555566", "555566667777888899", "666677778888999900", "123456789012345678", "123456789012345679", "323456789012345678", "423456789012345678"];
const NOW = 1_797_000_000;
const PNG = new Uint8Array([137, 80, 78, 71]);
type Rep = Record<string, unknown> | null;
const BASE = { ok: true, id: 12, joueur: "AbCd1234", nom: "Brennos", sorte: "orange", etat: "ouvert", points: 1, parties: 23, alt: "Une image", salon: SALON, message: MESSAGE, par: null, le: null, raison: null, mot: null, mp: null, discord: null, avertis: [], exclus: [], bilan: null };
const dossier = (o: Record<string, unknown> = {}): DossierSuivi => lireDossier({ ...BASE, ...o })!;
const labels = (d: DossierSuivi, p: Presence) => boutonsDuDossier(d, p).map((b) => b["label"]);

function monde(sql: Record<string, Rep | ((a: Record<string, unknown>) => Rep)>, o: { membre?: number; prive?: number; poste?: number; roles?: string; dessin?: number; lu?: number } = {}) {
  const rpc: { name: string; args: Record<string, unknown> }[] = [];
  const appels: { method: string; path: string; body: Record<string, unknown>; files: number }[] = [];
  const dits: string[] = [];
  let change: Rep = null;
  const taches: Promise<unknown>[] = [];
  const discord = (method: string, path: string): DiscordReply => {
    if (path.endsWith("/roles")) return { status: 200, body: [{ id: ROLE, name: o.roles ?? "🛡️ Staff" }, { id: GUILD, name: "@everyone" }] };
    if (path.includes("/members/")) return { status: o.membre ?? 200, body: {} };
    if (path === "/users/@me/channels") return { status: 200, body: { id: PRIVE } };
    if (path === `/channels/${PRIVE}/messages`) return { status: o.prive ?? 200, body: { id: MESSAGE } };
    if (method === "GET") return { status: o.lu ?? 200, body: { components: [{ type: 12, items: [{ media: { url: "https://cdn.discordapp.com/a/dossier.png?ex=1" } }] }] } };
    return { status: method === "POST" ? (o.poste ?? 200) : (o.dessin ?? 200), body: { id: MESSAGE } };
  };
  const deps = {
    guildId: GUILD,
    botId: APP,
    nowSeconds: () => NOW,
    log: () => undefined,
    sleep: async () => undefined,
    botAccepted: async () => true,
    cleDeService: async (cle: string) => cle === "la-bonne-cle",
    fichierDiscord: async () => PNG,
    rpc: async (name: string, args: Record<string, unknown>) => {
      rpc.push({ name, args });
      // Comme la base : une fois un geste accepté, « suivi_voir » rend le dossier changé.
      if (name === "suivi_voir" && change) return change;
      const r = sql[name];
      const rendu = typeof r === "function" ? r(args) : (r ?? null);
      if (rendu?.["ok"] === true && (name === "suivi_mp" || name === "suivi_relier" || (name === "suivi_agir" && args["p_action"] !== "voir"))) change = rendu;
      return rendu;
    },
    discord: async (method: string, path: string, call?: DiscordCall) => {
      appels.push({ method, path, body: (call?.body ?? {}) as Record<string, unknown>, files: call?.files?.length ?? 0 });
      return discord(method, path);
    },
    webhook: async (_m: string, _p: string, call?: DiscordCall) => (dits.push(String((call?.body as Record<string, unknown>)["content"])), { status: 200, body: null }),
    background: (t: Promise<unknown>) => void taches.push(t),
  } as unknown as Deps;
  return { deps, rpc, appels, dits, finir: () => Promise.all(taches), refait: () => JSON.stringify(appels.filter((a) => a.method === "PATCH").at(-1)?.body ?? null) };
}
const clic = (m: ReturnType<typeof monde>, geste: string, o: { roles?: string[]; droits?: string; data?: Record<string, unknown>; guild?: string; retard?: number } = {}) =>
  suiviInteraction(
    { guild_id: o.guild ?? GUILD, application_id: APP, token: "jeton", member: { user: { id: STAFF }, roles: o.roles ?? [ROLE], permissions: o.droits ?? "0" }, data: o.data ?? {} },
    `suivi:${geste}:12`,
    NOW - (o.retard ?? 0),
    m.deps,
  ).then(async (r) => (await r.json()) as { type: number; data: Record<string, unknown> });
const envoi = (dossierEnvoye: unknown, cle = "la-bonne-cle") => {
  const form = new FormData();
  form.append("dossier", JSON.stringify(dossierEnvoye));
  form.append("image", new Blob([PNG], { type: "image/png" }), "d.png");
  return new Request("https://p.supabase.co/functions/v1/code-discord/suivi/dossier", { method: "POST", headers: { authorization: `Bearer ${cle}` }, body: form });
};
const RECU = { joueur: "AbCd1234", nom: "Brennos", sorte: "orange", points: 1, parties: 23, alt: "Une image", salon: SALON };

describe("ce que montre un dossier", () => {
  it("dit joliment quand le joueur n'est pas sur le serveur, sans l'affirmer quand ce n'est pas sûr", () => {
    expect(motsDuDossier(dossier(), "inconnu")).toBe("**Jamais averti**\nCe joueur n'a pas été retrouvé sur le serveur Discord");
    expect(motsDuDossier(dossier({ discord: JOUEUR }), "absent")).toContain("Ce joueur n'est pas présent sur le serveur Discord");
    expect(motsDuDossier(dossier({ discord: JOUEUR }), "present")).toContain(`Discord : <@${JOUEUR}>`);
  });
  it("compte les avertissements, avec leur date et leur auteur", () => {
    const avertis = [{ par: STAFF, le: "2026-11-24T13:36:00Z" }, { par: APP, le: "2026-12-01T09:00:00Z" }];
    expect(motsDuDossier(dossier({ avertis }), "inconnu")).toContain(`**Déjà averti 2 fois**\nLe 24 novembre, par <@${STAFF}>\nLe 1er décembre, par <@${APP}>`);
    expect(motsDuDossier(dossier({ exclus: avertis.slice(0, 1) }), "inconnu")).toContain("**Déjà exclu** le 24 novembre");
  });
  it("donne les boutons de la maquette", () => {
    expect(labels(dossier(), "inconnu")).toEqual(["Relier son Discord", "Avertir", "Exclure", "Rien à faire", "Ses parties"]);
    expect(labels(dossier(), "present")).toEqual(["Relier son Discord", "Avertir", "Exclure", "Rien à faire", "Ses parties"]);
    expect(labels(dossier({ discord: JOUEUR }), "present")).toEqual(["Changer son Discord", "Avertir", "Exclure", "Rien à faire", "Ses parties"]);
    expect(labels(dossier({ sorte: "vert", discord: JOUEUR }), "present")).toEqual(["Inviter à jouer", "Changer son Discord", "Rien à faire", "Ses parties"]);
    expect(labels(dossier({ sorte: "vert" }), "absent")).toEqual(["Relier son Discord", "Rien à faire", "Ses parties"]);
    expect(labels(dossier({ etat: "exclure" }), "inconnu")).toEqual(["C'est fait sur OpenFront", "Annuler l'exclusion", "Ses parties"]);
    for (const etat of ["exclu", "averti", "invite", "rien", "remplace"]) expect(labels(dossier({ etat }), "present")).toEqual(["Ses parties"]);
  });
  it("écrit la décision, puis le bilan", () => {
    const t = motsDuDossier(dossier({ etat: "exclu", par: STAFF, le: "2026-11-24T13:36:00Z" }), "inconnu").replace(/[\u00a0\u202f]/g, " ");
    expect(t).toContain(`**Exclu** par <@${STAFF}>, le 24 novembre à 14 h 36`);
    expect(motsDuDossier(dossier({ etat: "averti", par: STAFF, le: "2026-11-24T13:36:00Z", bilan: { parties: 4, points: 215 } }), "inconnu")).toContain("Depuis : 4 parties en team, +2,15 points");
  });
  it("ne dit « vous rapportez » que si c'est vrai, et neutralise la mise en forme d'un pseudo", () => {
    expect(messagePrive(dossier({ etat: "invite", points: 336 }))).toContain("vous lui rapportez des points");
    expect(messagePrive(dossier({ etat: "invite", points: -46 }))).not.toContain("rapportez");
    expect(brut("**@here** [x](y)")).not.toMatch(/(^|[^\\])[*@[(]/);
  });
});

describe("l'envoi d'un dossier", () => {
  it("poste l'image, mentionne le rôle de l'équipe et note le message", async () => {
    const m = monde({ suivi_ouvrir: { ...BASE, etat: "attente", message: null }, suivi_poste: { ok: true } });
    expect(await (await suiviDossier(envoi(RECU), m.deps)).json()).toEqual({ ok: true });
    const poste = m.appels.find((a) => a.method === "POST")!;
    expect(poste).toMatchObject({ path: `/channels/${SALON}/messages`, files: 1, body: { allowed_mentions: { parse: [], roles: [ROLE] }, nonce: "suivi-12", enforce_nonce: true } });
    expect(JSON.stringify(poste.body)).toContain("suivi:avertir:12");
    expect(m.rpc.at(-1)).toEqual({ name: "suivi_poste", args: { p_id: 12, p_salon: SALON, p_message: MESSAGE } });
  });
  it("ne mentionne personne pour un joueur à inviter", async () => {
    const m = monde({ suivi_ouvrir: { ...BASE, sorte: "vert", etat: "attente", message: null }, suivi_poste: { ok: true } });
    await suiviDossier(envoi({ ...RECU, sorte: "vert" }), m.deps);
    expect(m.appels.find((a) => a.method === "POST")!.body["allowed_mentions"]).toEqual({ parse: [] });
  });
  it("refuse une mauvaise clé et un dossier illisible, et ne reposte rien de déjà ouvert", async () => {
    const m = monde({ suivi_ouvrir: { ok: true, deja: true } });
    expect((await suiviDossier(envoi(RECU, "autre"), m.deps)).status).toBe(401);
    expect((await suiviDossier(envoi({ ...RECU, salon: "x" }), m.deps)).status).toBe(400);
    expect(await (await suiviDossier(envoi(RECU), m.deps)).json()).toEqual({ ok: true, deja: true });
    expect(m.appels).toEqual([]);
  });
  it("retire un message dont le numéro ne se note pas, et dit le refus de Discord", async () => {
    const m = monde({ suivi_ouvrir: { ...BASE, etat: "attente", message: null } });
    expect((await suiviDossier(envoi(RECU), m.deps)).status).toBe(503);
    expect(m.appels.at(-1)).toMatchObject({ method: "DELETE", path: `/channels/${SALON}/messages/${MESSAGE}` });
    const ferme = monde({ suivi_ouvrir: { ...BASE, etat: "attente", message: null } }, { poste: 403 });
    expect(await (await suiviDossier(envoi(RECU), ferme.deps)).json()).toEqual({ ok: false, error: "discord", statut: 403 });
  });
  it("ajoute le bilan au message, et ne le note qu'une fois écrit", async () => {
    const sql = { suivi_voir: { ...BASE, etat: "averti", par: STAFF, le: "2026-11-24T13:36:00Z" }, suivi_bilan: { ok: true } };
    const demander = async (m: ReturnType<typeof monde>) => (await suiviBilan(new Request("https://p.supabase.co/x/suivi/bilan", { method: "POST", headers: { authorization: "Bearer la-bonne-cle" }, body: JSON.stringify({ id: 12, parties: 1, points: 50 }) }), m.deps)).json();
    const m = monde(sql);
    expect(await demander(m)).toEqual({ ok: true });
    expect(m.refait()).toContain("Depuis : 1 partie en team, +0,50 point");
    const panne = monde(sql, { dessin: 500 });
    expect(await demander(panne)).toEqual({ ok: false, error: "discord" });
    expect(panne.rpc.map((r) => r.name)).toEqual(["suivi_voir"]);
    // Effacé à la main : il n'y a plus rien à écrire, il ne se redemande pas sans fin.
    expect(await demander(monde(sql, { lu: 404 }))).toEqual({ ok: true });
  });
});

describe("les boutons", () => {
  it("exclure pose la question sur le même message, avec la même image et le rôle vérifié", async () => {
    const m = monde({ suivi_agir: { ...BASE, etat: "exclure" } });
    expect((await clic(m, "exclure")).type).toBe(6);
    await m.finir();
    expect(m.rpc[0]).toEqual({ name: "suivi_agir", args: { p_id: 12, p_action: "exclure", p_par: STAFF, p_role: true } });
    expect(m.refait()).toContain("bien faite sur OpenFront ?");
    expect(m.appels.at(-1)).toMatchObject({ method: "PATCH", path: `/channels/${SALON}/messages/${MESSAGE}`, files: 1 });
  });
  it("ne tient pour l'équipe que le rôle signé par Discord ou un administrateur", async () => {
    for (const [o, attendu] of [[{ roles: [] }, false], [{ roles: [APP] }, false], [{ roles: [], droits: "8" }, true]] as const) {
      const m = monde({ suivi_agir: { ok: false, error: "reserve" } });
      await clic(m, "rien", { ...o, roles: [...o.roles] });
      await m.finir();
      expect(m.rpc[0]!.args["p_role"]).toBe(attendu);
      expect(m.dits).toEqual([SUIVI_MESSAGES.reserve]);
      expect(m.refait()).toBe("null");
    }
    expect(await roleDeLEquipe(monde({}, { roles: "Staffeur du dimanche" }).deps)).toBeNull();
  });
  it("remet le message à jour quand un autre a décidé avant", async () => {
    const m = monde({ suivi_agir: { ok: false, error: "deja_fait" }, suivi_voir: { ...BASE, etat: "rien", par: APP, le: "2026-11-24T13:36:00Z" } });
    await clic(m, "exclure");
    await m.finir();
    expect(m.dits).toEqual([SUIVI_MESSAGES.deja_fait]);
    expect(m.refait()).toContain(`Rien à faire** par <@${APP}>`);
  });
  it("« Avertir » sur un message périmé le remet aussi à jour", async () => {
    const m = monde({ suivi_agir: { ok: false, error: "deja_fait" }, suivi_voir: { ...BASE, etat: "rien", par: APP, le: "2026-11-24T13:36:00Z" } });
    expect((await clic(m, "avertir")).data["content"]).toBe(SUIVI_MESSAGES.deja_fait);
    await m.finir();
    expect(m.refait()).toContain("Rien à faire**");
  });
  it("avertir ouvre une petite fenêtre, puis écrit au joueur et le note", async () => {
    const averti = { ...BASE, etat: "averti", discord: JOUEUR, par: STAFF, le: "2026-11-24T13:36:00Z", raison: "Trop peu" };
    const m = monde({ suivi_agir: (a) => (a["p_action"] === "voir" ? { ...BASE, discord: JOUEUR } : averti), suivi_voir: { ...BASE, discord: JOUEUR }, suivi_mp: { ...averti, mp: "envoye" } });
    expect(await clic(m, "avertir")).toMatchObject({ type: 9, data: { custom_id: "suivi:averti:12" } });
    const champ = (id: string, value: string) => ({ type: 18, component: { type: 4, custom_id: id, value } });
    expect((await clic(m, "averti", { data: { components: [champ("raison", "Trop peu"), champ("mot", "")] } })).type).toBe(6);
    await m.finir();
    expect(m.rpc.find((r) => r.args["p_action"] === "avertir")!.args).toMatchObject({ p_raison: "Trop peu", p_mot: "" });
    expect(m.appels.find((a) => a.path === `/channels/${PRIVE}/messages`)!.body["content"]).toContain("Trop peu");
    expect(m.refait()).toContain(`Message privé envoyé à <@${JOUEUR}>`);
    expect(m.dits).toEqual([]);
  });
  it("donne le texte à copier quand le message privé ne peut pas partir", async () => {
    const averti = { ...BASE, etat: "averti", par: STAFF, le: "2026-11-24T13:36:00Z" };
    const inconnu = monde({ suivi_agir: averti, suivi_voir: BASE });
    await clic(inconnu, "averti");
    await inconnu.finir();
    expect(inconnu.dits[0]).toContain("Le texte à lui copier");
    expect(inconnu.refait()).toContain("À lui dire en jeu");
    const ferme = monde({ suivi_agir: { ...averti, discord: JOUEUR }, suivi_voir: { ...BASE, discord: JOUEUR }, suivi_mp: { ...averti, discord: JOUEUR, mp: "refuse" } }, { prive: 403 });
    await clic(ferme, "averti");
    await ferme.finir();
    expect(ferme.rpc).toContainEqual({ name: "suivi_mp", args: { p_id: 12, p_envoye: false } });
    expect(ferme.dits[0]).toContain("refuse les messages privés");
  });
  it("n'invite pas, et ne note rien, si le joueur a quitté le serveur", async () => {
    const m = monde({ suivi_voir: { ...BASE, sorte: "vert", discord: JOUEUR } }, { membre: 404 });
    await clic(m, "inviter");
    await m.finir();
    expect(new Set(m.rpc.map((r) => r.name))).toEqual(new Set(["suivi_voir"]));
    expect(m.dits).toEqual([SUIVI_MESSAGES.absent]);
  });
  it("relie un membre choisi, jamais un robot", async () => {
    const m = monde({ suivi_agir: BASE, suivi_relier: { ...BASE, discord: JOUEUR } });
    expect(JSON.stringify(await clic(m, "relier"))).toContain("suivi:relie:12");
    const choix = (bot: boolean) => ({ data: { values: [JOUEUR], resolved: { users: { [JOUEUR]: { bot } } } } });
    expect((await clic(m, "relie", choix(true))).data["content"]).toBe(SUIVI_MESSAGES.robot);
    expect((await clic(m, "relie", choix(false))).data["content"]).toBe(SUIVI_MESSAGES.relie);
    await m.finir();
    expect(m.refait()).toContain(`Discord : <@${JOUEUR}>`);
  });
  it("ne fait rien ailleurs, en retard, ou sur un bouton inconnu", async () => {
    const m = monde({});
    for (const [g, o, mot] of [["exclure", { guild: APP }, SUIVI_MESSAGES.wrongPlace], ["effacer", {}, SUIVI_MESSAGES.wrongPlace], ["exclure", { retard: 5 }, SUIVI_MESSAGES.late]] as const) expect((await clic(m, g, o)).data["content"]).toBe(mot);
    expect(m.rpc).toEqual([]);
  });
});
