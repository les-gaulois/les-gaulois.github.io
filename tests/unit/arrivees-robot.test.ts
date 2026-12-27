/**
 * Le bouton « REJOINDRE LE CLAN » de l'image de bienvenue : l'envoi par le robot des arrivées (`arrivees-robot.ts`) et la
 * porte de la fonction `code-discord` (`bienvenue.ts`), jusqu'au formulaire du ticket.
 */
import { describe, expect, it } from "vitest";
import { JOIN_LABEL } from "../../src/lib/arrivees-general";
import { posterLeSalut, type SalutAPoster } from "../../src/lib/arrivees-robot";
import { EMOJI_DU_BLASON } from "../../src/lib/emojis-discord";
import { BLASON_PIXEL, bienvenueAnnonce, guichetDe, lireSalut, REJOINDRE_LABEL } from "../../supabase/functions/code-discord/bienvenue";
import { handle, type Deps, type DiscordCall, type DiscordReply } from "../../supabase/functions/code-discord/index";
import { panelMessage, ticketInteraction } from "../../supabase/functions/code-discord/tickets";

const [GUILD, APP, SALON, GUICHET, JOUEUR, ARRIVEE] = ["987654321098765432", "222233334444555566", "555566667777888899", "555566667777888800", "123456789012345678", "1354000000000000001"];
const DESK = { category: "311111111111111111", journal: "322222222222222222", staff: "344444444444444444" };
const GIF = new TextEncoder().encode("GIF89a…");
const SALUT: SalutAPoster = { salon: SALON, joueur: JOUEUR, arrivee: ARRIVEE, guichet: GUICHET, alt: "Ho ! Un nouveau membre : Brennos.", image: GIF };
const PANNEAU = { author: { id: APP }, components: panelMessage(DESK, null)["components"] };
type Reponse = DiscordReply | null;

function monde(o: { lecture?: Reponse; envoi?: Reponse; emojis?: Reponse; accepte?: boolean } = {}) {
  const appels: { method: string; path: string; call?: DiscordCall }[] = [];
  const deps = {
    guildId: GUILD,
    botId: APP,
    log: () => undefined,
    nowSeconds: () => 1_794_000_000,
    botAccepted: async () => o.accepte ?? true,
    cleDeService: async (cle: string) => (cle === "muet" ? null : cle === "la-bonne-cle"),
    commandes: async () => null,
    siteImage: async () => null,
    discord: async (method: string, path: string, call?: DiscordCall) => {
      appels.push({ method, path, call });
      if (path.endsWith("/emojis")) return o.emojis === undefined ? { status: 200, body: { items: [{ id: "800000000000000001", name: BLASON_PIXEL }] } } : o.emojis;
      if (path === `/channels/${GUICHET}/messages?limit=50`) return o.lecture === undefined ? { status: 200, body: [{ author: { id: JOUEUR } }, PANNEAU] } : o.lecture;
      if (method === "POST") return o.envoi === undefined ? { status: 200, body: { id: "666677778888999900" } } : o.envoi;
      return { status: 200, body: [] };
    },
  } as unknown as Deps;
  const envoyer = (cle = "la-bonne-cle", salut: SalutAPoster = SALUT) => posterLeSalut({ url: "https://p.supabase.co/", key: cle, fetch: (async (url: string, init: RequestInit) => handle(new Request(url, init), deps)) as typeof fetch }, salut);
  return { deps, envoyer, postes: () => appels.filter((a) => a.method === "POST" && a.path === `/channels/${SALON}/messages`) };
}

describe("le salut posté par « Le Gaulois »", () => {
  it("poste le GIF avec le bouton bleu au blason et le site, en ne mentionnant que le nouveau venu", async () => {
    const m = monde();
    expect(await m.envoyer()).toEqual({ etat: "poste" });
    const { body, files } = m.postes()[0]!.call! as { body: Record<string, unknown>; files: { name: string; type: string; bytes: Uint8Array }[] };
    expect(files.map((f) => [f.name, f.type, [...f.bytes]])).toEqual([["bienvenue-gaulois.gif", "image/gif", [...GIF]]]);
    expect(body).toEqual({
      content: `<@${JOUEUR}>`,
      allowed_mentions: { parse: [], users: [JOUEUR] },
      attachments: [{ id: 0, filename: "bienvenue-gaulois.gif", description: SALUT.alt }],
      components: [
        {
          type: 1,
          components: [
            { type: 2, style: 1, label: "REJOINDRE LE CLAN", emoji: { id: "800000000000000001", name: BLASON_PIXEL }, custom_id: `ticket:ouvrir:recrutement:${DESK.category}:${DESK.journal}:${DESK.staff}` },
            { type: 2, style: 5, label: "Le site du clan", url: "https://les-gaulois.github.io" },
          ],
        },
      ],
      nonce: `b${ARRIVEE}`,
      enforce_nonce: true,
    });
    // Discord refuse un nonce de plus de 25 signes.
    expect(String(body["nonce"]).length).toBeLessThanOrEqual(25);
    expect([REJOINDRE_LABEL, BLASON_PIXEL]).toEqual([JOIN_LABEL, EMOJI_DU_BLASON]);
  });

  it("un clic sur ce bouton ouvre le formulaire du ticket", async () => {
    const m = monde();
    await m.envoyer();
    const components = (m.postes()[0]!.call!.body as { components: { components: { custom_id?: string }[] }[] }).components;
    const reponse = await ticketInteraction(
      { type: 3, guild_id: GUILD, application_id: APP, channel_id: SALON, member: { user: { id: JOUEUR, username: "brennos" }, roles: [], permissions: "0" }, message: { author: { id: APP }, components }, data: { custom_id: components[0]!.components[0]!.custom_id } },
      m.deps,
    );
    const formulaire = (await reponse.json()) as { type: number; data: { title: string } };
    expect(formulaire.type).toBe(9);
    expect(formulaire.data.title).toBe("Rejoindre le clan");
  });

  it("sans l'émoji, le bouton part quand même", async () => {
    const m = monde({ emojis: null });
    expect(await m.envoyer()).toEqual({ etat: "poste" });
    expect(JSON.stringify(m.postes()[0]!.call!.body)).not.toContain("emoji");
  });

  it("dit « refuse » quand rien n'est parti, sans rien poster", async () => {
    const autre = { ...PANNEAU, author: { id: JOUEUR } };
    for (const [o, cle] of [[{}, "autre"], [{}, "muet"], [{ accepte: false }, "la-bonne-cle"], [{ lecture: { status: 403, body: null } }, "la-bonne-cle"], [{ lecture: null }, "la-bonne-cle"], [{ lecture: { status: 200, body: [autre] } }, "la-bonne-cle"]] as const) {
      const m = monde(o as Parameters<typeof monde>[0]);
      expect((await m.envoyer(cle)).etat).toBe("refuse");
      expect(m.postes()).toEqual([]);
    }
    expect((await monde().envoyer("la-bonne-cle", { ...SALUT, salon: "../x" })).etat).toBe("refuse");
  });

  it("un refus de Discord laisse la place au secours ; un silence, non : le message est peut-être parti", async () => {
    expect((await monde({ envoi: { status: 403, body: null } }).envoyer()).etat).toBe("refuse");
    expect((await monde({ envoi: null }).envoyer()).etat).toBe("panne");
    expect((await monde({ envoi: { status: 502, body: null } }).envoyer()).etat).toBe("panne");
    const coupe = await posterLeSalut({ url: "https://p.supabase.co", key: "k", fetch: async () => Promise.reject(new Error("coupé")) }, SALUT);
    expect(coupe.etat).toBe("panne");
    // La fonction d'avant ne connaît pas cette adresse.
    const ancienne = await posterLeSalut({ url: "https://p.supabase.co", key: "k", fetch: async () => new Response("Adresse inconnue.", { status: 404 }) }, SALUT);
    expect(ancienne.etat).toBe("refuse");
    const eteinte = await posterLeSalut({ url: "https://p.supabase.co", key: "k", fetch: async () => Response.json({ code: "BOOT_ERROR" }, { status: 503 }) }, SALUT);
    expect(eteinte.etat).toBe("refuse");
  });

  it("reprend le guichet le plus récent, et lit un salut strictement", async () => {
    const neuf = { author: { id: APP }, components: panelMessage({ ...DESK, staff: "355555555555555555" }, null)["components"] };
    expect(guichetDe([neuf, PANNEAU], APP)?.staff).toBe("355555555555555555");
    expect(guichetDe("rien", APP)).toBeNull();
    expect(lireSalut({ ...SALUT, joueur: 12 })).toBeNull();
    expect((await bienvenueAnnonce(new Request("https://p/bienvenue/annonce", { method: "POST", headers: { authorization: "Bearer la-bonne-cle" }, body: "{}" }), monde().deps)).status).toBe(400);
  });
});
