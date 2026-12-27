/**
 * « À la une » du marché, hors du serveur SQL : les boutons et les messages de la fonction `code-discord` (`marche.ts`), et les
 * bandeaux dessinés par `scripts/fabriquer-bandeaux-une.ts`.
 */
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { dessinerLeBandeau, RARETES_DU_MARCHE } from "../../scripts/fabriquer-bandeaux-une";
import { uneDAbord } from "../../src/lib/village/cours-du-marche";
import { BANDEAUX_UNE } from "../../supabase/functions/code-discord/bandeaux-une";
import { liveDeps, type Deps, type DiscordCall, type DiscordReply } from "../../supabase/functions/code-discord/index";
import { MARCHE_MESSAGES, annonceMessage, lireAnnonce, marcheAnnonce, marcheInteraction, marcheTic, refusDeLaUne } from "../../supabase/functions/code-discord/marche";

const [GUILD, APP, SALON, MESSAGE, JOUEUR] = ["987654321098765432", "222233334444555566", "555566667777888899", "666677778888999900", "123456789012345678"];
const NOW = 1_794_000_000;
const PNG = new Uint8Array([137, 80, 78, 71]);
type Rep = Record<string, unknown> | null;
const plain = (t: string) => t.replace(/[\u00a0\u202f]/g, " ");

function monde(sql: Record<string, Rep | ((args: Record<string, unknown>) => Rep)> = {}, discord: (method: string, path: string) => DiscordReply | null = (m) => (m === "POST" ? { status: 200, body: { id: MESSAGE } } : { status: 204, body: null })) {
  const rpc: { name: string; args: Record<string, unknown> }[] = [];
  const appels: { method: string; path: string; call?: DiscordCall }[] = [];
  const reponses: Record<string, unknown>[] = [];
  const taches: Promise<unknown>[] = [];
  const deps = {
    guildId: GUILD,
    botId: APP,
    projectUrl: "https://abcdefghijklmnopqrst.supabase.co",
    nowSeconds: () => NOW,
    log: () => undefined,
    sleep: async () => undefined,
    botAccepted: async () => true,
    cleDeService: async (cle: string) => cle === "la-bonne-cle",
    rpc: async (name: string, args: Record<string, unknown>) => {
      rpc.push({ name, args });
      const r = sql[name];
      return typeof r === "function" ? r(args) : (r ?? null);
    },
    discord: async (method: string, path: string, call?: DiscordCall) => {
      appels.push({ method, path, call });
      return discord(method, path);
    },
    webhook: async (_m: string, _p: string, call?: DiscordCall) => {
      reponses.push(call?.body as Record<string, unknown>);
      return { status: 200, body: null };
    },
    fichierDiscord: async () => PNG,
    background: (t: Promise<unknown>) => void taches.push(t),
  } as unknown as Deps;
  return { deps, rpc, appels, reponses, finir: async () => void (await Promise.all(taches)) };
}

const OFFRE = { sorte: "offre", id: 54, salon: SALON, prix: 1800, alt: "@brennos vend au marché." };
const annonceReq = (annonce: unknown = OFFRE, cle = "la-bonne-cle", image = true) => {
  const form = new FormData();
  form.append("annonce", JSON.stringify(annonce));
  if (image) form.append("image", new Blob([PNG], { type: "image/png" }), "a.png");
  return new Request("https://p.supabase.co/functions/v1/code-discord/marche/annonce", { method: "POST", headers: { authorization: `Bearer ${cle}` }, body: form });
};

const ANCIEN = "666677778888999911";
const clic = { guild_id: GUILD, application_id: APP, token: "jeton", member: { user: { id: JOUEUR } } };
const PAYEE = { ok: true, une: 7, emplacement: "tete", objet: "casque-or", rarete: "legendaire", prix: 1800, salon: SALON, message: ANCIEN, fin: NOW + 86400 };
const message = { components: [{ type: 17, components: [{ type: 12, items: [{ media: { url: "https://cdn.discordapp.com/attachments/1/2/marche-offre-54.png?ex=1" }, description: "Les mots." }] }] }] };
const repond = (post: DiscordReply | null = { status: 200, body: { id: MESSAGE } }) => (m: string): DiscordReply | null => (m === "GET" ? { status: 200, body: message } : m === "POST" ? post : { status: 204, body: null });
const appuyer = async (m: ReturnType<typeof monde>, bouton: string) => {
  const r = await (await marcheInteraction(clic, bouton, NOW, m.deps)).json();
  await m.finir();
  return r as unknown;
};

describe("« Mettre en avant »", () => {
  it("demande d'abord, avec le prix du serveur, et n'appelle rien d'autre", async () => {
    const m = monde({ discord_une: { ok: true, emplacement: "tete", objet: "casque-or", prix: 100 } });
    expect(await appuyer(m, "marche:une:54")).toEqual({ type: 5, data: { flags: 64 } });
    expect(plain(String(m.reponses[0]!["content"]))).toBe("Mettre **Casque du chevalier d'or** à la une pendant 24 heures pour **100 statères** ?");
    expect(JSON.stringify(m.reponses[0])).toContain("marche:une-payer:54:100");
    expect(m.rpc.map((r) => r.name)).toEqual(["discord_une"]);
    const non = monde();
    expect(await appuyer(non, "marche:une-annuler:54")).toMatchObject({ type: 7, data: { content: MARCHE_MESSAGES.uneAnnule } });
    expect(await appuyer(non, "marche:une-payer:54")).toMatchObject({ type: 4 });
    expect(non.rpc).toEqual([]);
  });

  it("payée, reposte l'annonce sous son bandeau, garde son numéro, puis efface l'ancienne", async () => {
    const m = monde({ discord_payer_une: PAYEE, discord_une_posee: { ok: true, ouverte: true }, marche_une_rangee: { ok: true } }, repond());
    await appuyer(m, "marche:une-payer:54:100");
    expect(m.appels.map((a) => `${a.method} ${a.path}`)).toEqual([`GET /channels/${SALON}/messages/${ANCIEN}`, `POST /channels/${SALON}/messages`, `DELETE /channels/${SALON}/messages/${ANCIEN}`]);
    const { body, files } = m.appels[1]!.call!;
    expect(files!.map((f) => f.name)).toEqual(["marche-offre-54.png", "a-la-une.png"]);
    expect(body).toMatchObject({ nonce: "marche-u7", enforce_nonce: true, allowed_mentions: { parse: [], users: [JOUEUR] }, components: [{ type: 17, accent_color: 0xd79a26 }] });
    expect(JSON.stringify(body)).toContain(`-# <@${JOUEUR}> à la une, fin <t:${NOW + 86400}:R>`);
    expect(JSON.stringify(body)).toContain("marche:acheter:54");
    expect(JSON.stringify(body)).not.toContain("marche:une:54");
    expect(m.rpc.map((r) => r.name)).toEqual(["discord_payer_une", "discord_une_posee", "marche_une_rangee"]);
    expect(m.reponses[0]!["content"]).toBe("**Casque du chevalier d'or** est à la une pendant 24 heures.");
  });

  it("rend les statères si Discord refuse, et retire un message que le serveur n'a pas pu garder", async () => {
    const refus = monde({ discord_payer_une: PAYEE, discord_une_rendre: { ok: true, etat: "rendue" } }, repond({ status: 403, body: null }));
    await appuyer(refus, "marche:une-payer:54:100");
    expect(plain(String(refus.reponses[0]!["content"]))).toBe("Discord n'a pas pris l'annonce : vos 100 statères vous sont rendus.");
    expect(refus.appels.some((a) => a.method === "DELETE")).toBe(false);
    const perdu = monde({ discord_payer_une: PAYEE, discord_une_posee: { ok: false, error: "rendue" }, discord_une_rendre: { ok: true, etat: "rendue" } }, repond());
    await appuyer(perdu, "marche:une-payer:54:100");
    expect(perdu.appels.at(-1)).toMatchObject({ method: "DELETE", path: `/channels/${SALON}/messages/${MESSAGE}` });
    // Notée malgré une réponse perdue : l'annonce reste, et rien n'est dit rendu.
    const notee = monde({ discord_payer_une: PAYEE, discord_une_rendre: { ok: true, etat: "posee" } }, repond());
    await appuyer(notee, "marche:une-payer:54:100");
    expect(notee.appels.some((a) => a.method === "DELETE")).toBe(false);
    expect(notee.reponses[0]!["content"]).toContain("est à la une");
  });

  it("sans réponse de Discord, retrouve l'annonce au salon avant de rendre quoi que ce soit", async () => {
    const m = monde({ discord_payer_une: { ...PAYEE, deja: true, etat: "payee" }, discord_une_posee: { ok: true, ouverte: true, message: MESSAGE }, marche_une_rangee: { ok: true } }, (v, path) =>
      v === "GET" ? { status: 200, body: path.includes("?limit") ? [{ id: MESSAGE, author: { id: APP }, ...message }, { id: ANCIEN, author: { id: APP }, ...message }] : message } : v === "POST" ? null : { status: 204, body: null });
    await appuyer(m, "marche:une-payer:54:100");
    expect(m.rpc.find((r) => r.name === "discord_une_posee")!.args["p_message"]).toBe(MESSAGE);
    expect(m.rpc.some((r) => r.name === "discord_une_rendre")).toBe(false);
  });

  it("un second clic, un refus ou un robot muet ne postent rien", async () => {
    for (const sql of [{ ok: true, deja: true, etat: "posee", emplacement: "tete", objet: "casque-or" }, { ok: false, error: "complet", libre_le: NOW }]) {
      const m = monde({ discord_payer_une: sql });
      await appuyer(m, "marche:une-payer:54:100");
      expect(m.appels).toEqual([]);
    }
    const muet = monde({ discord_payer_une: PAYEE });
    muet.deps.botAccepted = async () => false;
    await appuyer(muet, "marche:une-payer:54:100");
    expect(muet.rpc).toEqual([]);
    expect(refusDeLaUne({ error: "complet", libre_le: NOW })).toBe(`Toutes les places à la une sont prises. La prochaine se libère <t:${NOW}:R>.`);
    expect(refusDeLaUne({ error: "pas_le_vendeur" })).toBe("Seul le vendeur peut mettre cet objet en avant.");
    expect(plain(refusDeLaUne({ error: "solde_insuffisant", manque: 70 }))).toBe("Il vous manque 70 statères.");
    expect(refusDeLaUne({ error: "inconnu" })).not.toContain("achat");
  });
});

describe("la fin des 24 heures", () => {
  const finie = { une: 7, offre: 54, salon: SALON, message: MESSAGE, prix: 1800, mention: JOUEUR };
  it("remet l'annonce à la normale sur place, et efface l'ancienne restée", async () => {
    const m = monde({ marche_unes_a_ranger: { ok: true, finies: [finie], anciens: [{ une: 6, salon: SALON, message: ANCIEN }] }, marche_une_rangee: { ok: true } }, repond());
    await marcheTic(m.deps);
    await m.finir();
    expect(m.appels.map((a) => a.method)).toEqual(["DELETE", "GET", "PATCH"]);
    const { body, files } = m.appels[2]!.call!;
    expect(files!.map((f) => f.name)).toEqual(["marche-offre-54.png"]);
    expect(body).not.toHaveProperty("nonce");
    expect(JSON.stringify(body)).toContain("marche:une:54");
    expect(m.rpc.filter((r) => r.name === "marche_une_rangee").map((r) => r.args)).toEqual([{ p_une: 6, p_quoi: "ancien" }, { p_une: 7, p_quoi: "finie" }]);
  });

  it("une mise remboursée faute de réponse : le message parti malgré tout s'efface, pas celui que le serveur garde", async () => {
    const m = monde({ marche_unes_a_ranger: { ok: true, finies: [], anciens: [], rendues: [{ offre: 54, salon: SALON, message: ANCIEN }] } }, (v) =>
      v === "GET" ? { status: 200, body: [{ id: MESSAGE, author: { id: APP }, ...message }, { id: ANCIEN, author: { id: APP }, ...message }] } : { status: 204, body: null });
    await marcheTic(m.deps);
    await m.finir();
    expect(m.appels.filter((a) => a.method === "DELETE").map((a) => a.path)).toEqual([`/channels/${SALON}/messages/${MESSAGE}`]);
  });

  it("Discord en panne : rien n'est noté, le passage suivant réessaie", async () => {
    const m = monde({ marche_unes_a_ranger: { ok: true, finies: [finie], anciens: [{ une: 6, salon: SALON, message: ANCIEN }] } }, () => null);
    await marcheTic(m.deps);
    await m.finir();
    expect(m.rpc.some((r) => r.name === "marche_une_rangee")).toBe(false);
  });
});

describe("les images", () => {
  it("une annonce refaite pendant ses 24 heures garde son bandeau", async () => {
    const m = monde({ marche_message_voir: { ok: true, ouverte: true, poste: true, une: { rarete: "epique", fin: NOW + 60 } } }, (v) =>
      v === "GET" ? { status: 200, body: [{ id: MESSAGE, author: { id: APP }, ...message }] } : { status: 200, body: null });
    await marcheAnnonce(annonceReq({ ...OFFRE, refaire: true }), m.deps);
    expect(m.appels[1]!.call!.files!.map((f) => f.name)).toEqual(["marche-offre-54.png", "a-la-une.png"]);
  });

  it("une rareté, un bandeau : les PNG du robot sont ceux du dessin", async () => {
    expect(Object.keys(BANDEAUX_UNE)).toEqual([...RARETES_DU_MARCHE]);
    for (const rarete of RARETES_DU_MARCHE) {
      const { data, info } = await sharp(Buffer.from(BANDEAUX_UNE[rarete]!.png, "base64")).ensureAlpha().resize(300, 52, { kernel: "nearest" }).raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([300, 52]);
      const dessin = dessinerLeBandeau(rarete).data;
      let ecart = 0;
      for (let i = 0; i < dessin.length; i++) if (dessin[i - (i % 4) + 3] !== 0) ecart = Math.max(ecart, Math.abs(dessin[i]! - data[i]!));
      expect(ecart, rarete).toBeLessThanOrEqual(12);
    }
  });

  it("ne lit une image jointe que chez Discord", async () => {
    const lus: string[] = [];
    const deps = liveDeps({ get: () => undefined } as never, (async (u: string) => (lus.push(String(u)), new Response(PNG))) as unknown as typeof fetch);
    expect(await deps.fichierDiscord!("https://exemple.fr/a.png")).toBeNull();
    expect(await deps.fichierDiscord!("http://cdn.discordapp.com/a.png")).toBeNull();
    expect(lus).toEqual([]);
    expect([...(await deps.fichierDiscord!("https://cdn.discordapp.com/a.png"))!]).toEqual([...PNG]);
  });

  it("une demande n'a pas le bouton, et l'écran montre d'abord ce qui est à la une", () => {
    expect(JSON.stringify(annonceMessage(lireAnnonce({ ...OFFRE, sorte: "demande", prix: null })!))).not.toContain("marche:une");
    const [a, b, c] = ["a", "b", "c"].map((objet) => ({ emplacement: "tete", objet }));
    expect(uneDAbord([a!, b!, c!], ["tete/c", "tete/b"])).toEqual([c, b, a]);
  });
});
