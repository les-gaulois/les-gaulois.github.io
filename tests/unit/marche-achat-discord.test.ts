/**
 * L'achat au marché depuis Discord, hors du serveur SQL : l'envoi par le robot (`marche-robot.ts`, `sendMarche`), et la
 * fonction `code-discord` (`marche.ts`) : l'annonce, ses boutons, l'effacement.
 */
import { describe, expect, it, vi } from "vitest";
import { sendMarche, type AnnonceDuMarche, type ImageDuMarche } from "../../src/lib/marche-discord";
import { robotDuMarche, salonDuLien, type EnvoiDuRobot } from "../../src/lib/marche-robot";
import { handle, liveDeps, type Deps, type DiscordCall, type DiscordReply } from "../../supabase/functions/code-discord/index";
import { MARCHE_MESSAGES, annonceMessage, lireAnnonce, marcheAnnonce, marcheInteraction, marcheTic, refusEnMots } from "../../supabase/functions/code-discord/marche";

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
const OUVERTE = { ok: true, ouverte: true, poste: false };

describe("l'annonce postée par le robot", () => {
  it("poste l'image avec « Acheter » et « Voir le marché », puis garde le numéro du message", async () => {
    const m = monde({ marche_message_voir: OUVERTE, marche_message_noter: { ok: true, ouverte: true } });
    expect(await (await marcheAnnonce(annonceReq(), m.deps)).json()).toEqual({ ok: true });
    expect(m.appels.map((a) => `${a.method} ${a.path}`)).toEqual([`POST /channels/${SALON}/messages`]);
    expect([...m.appels[0]!.call!.files![0]!.bytes]).toEqual([...PNG]);
    const boutons = (annonceMessage(lireAnnonce(OFFRE)!)["components"] as { components: { label: string; custom_id?: string; url?: string }[] }[])[1]!.components;
    expect(boutons.map((b) => plain(b.label))).toEqual(["Acheter pour 1 800 statères", "Mettre en avant", "Voir le marché"]);
    expect(boutons[0]!.custom_id).toBe("marche:acheter:54");
    expect(m.rpc.at(-1)).toEqual({ name: "marche_message_noter", args: { p_sorte: "offre", p_id: 54, p_salon: SALON, p_message: MESSAGE, p_reveil: "https://abcdefghijklmnopqrst.supabase.co/functions/v1/code-discord/marche/tic" } });
  });

  it("une demande n'a que « Voir le marché », et un prix de demande est refusé", () => {
    const demande = lireAnnonce({ ...OFFRE, sorte: "demande", prix: null })!;
    expect(JSON.stringify(annonceMessage(demande))).not.toContain("acheter");
    expect(lireAnnonce({ ...OFFRE, sorte: "demande" })).toBeNull();
    expect(lireAnnonce({ ...OFFRE, prix: null })).toBeNull();
    expect(lireAnnonce({ ...OFFRE, salon: "../x" })).toBeNull();
  });

  it("ne fait rien sans la clé de service, ni avec une annonce illisible", async () => {
    for (const [req, statut] of [[annonceReq(OFFRE, "autre"), 401], [annonceReq({}), 400], [annonceReq(OFFRE, "la-bonne-cle", false), 400]] as const) {
      const m = monde({ marche_message_voir: OUVERTE });
      expect((await marcheAnnonce(req, m.deps)).status).toBe(statut);
      expect(m.appels).toEqual([]);
    }
  });

  it("ne poste ni deux fois la même annonce, ni une offre déjà fermée", async () => {
    for (const vu of [{ ok: true, ouverte: true, poste: true }, { ok: true, ouverte: false, poste: false }]) {
      const m = monde({ marche_message_voir: vu });
      expect(await (await marcheAnnonce(annonceReq(), m.deps)).json()).toEqual({ ok: true });
      expect(m.appels).toEqual([]);
    }
  });

  it("une panne n'est pas un refus : serveur ou robot muet, l'annonce attend ; déjà postée, elle ne repart jamais", async () => {
    const muet = monde({ marche_message_voir: OUVERTE });
    muet.deps.cleDeService = async () => null;
    expect((await marcheAnnonce(annonceReq(), muet.deps)).status).toBe(503);
    const robot = monde({ marche_message_voir: OUVERTE });
    robot.deps.botAccepted = async () => false;
    expect((await marcheAnnonce(annonceReq(), robot.deps)).status).toBe(503);
    const deja = monde({ marche_message_voir: { ok: true, ouverte: true, poste: true } });
    deja.deps.botAccepted = async () => false;
    expect(await (await marcheAnnonce(annonceReq(), deja.deps)).json()).toEqual({ ok: true });
    expect([...muet.appels, ...robot.appels, ...deja.appels]).toEqual([]);
  });

  it("dit le refus de Discord, et retire un message dont le numéro n'a pas pu être gardé", async () => {
    const refuse = monde({ marche_message_voir: OUVERTE }, () => ({ status: 403, body: null }));
    expect(await (await marcheAnnonce(annonceReq(), refuse.deps)).json()).toEqual({ ok: false, error: "discord", statut: 403 });
    const sansNumero = monde({ marche_message_voir: OUVERTE });
    expect((await marcheAnnonce(annonceReq(), sansNumero.deps)).status).toBe(503);
    expect(sansNumero.appels.at(-1)).toMatchObject({ method: "DELETE", path: `/channels/${SALON}/messages/${MESSAGE}` });
  });

  it("efface aussitôt une offre fermée pendant l'envoi", async () => {
    const m = monde({ marche_message_voir: OUVERTE, marche_message_noter: { ok: true, ouverte: false }, marche_messages_a_effacer: { ok: true, messages: [{ sorte: "offre", id: 54, salon: SALON, message: MESSAGE }] }, marche_message_efface: { ok: true } });
    await marcheAnnonce(annonceReq(), m.deps);
    await m.finir();
    expect(m.appels.at(-1)!.method).toBe("DELETE");
  });
});

describe("l'image refaite sur place", () => {
  const REFAIRE = { ...OFFRE, refaire: true };
  const POSTEE = { ok: true, ouverte: true, poste: true };
  const mien = (id: string, fichier: string) => ({ id, author: { id: APP }, components: [{ type: 12, items: [{ media: { url: `https://cdn.discordapp.com/attachments/1/2/${fichier}?ex=1` } }] }], attachments: [] });
  const salon = (messages: unknown, patch = 200) => monde({ marche_message_voir: POSTEE }, (m) => (m === "GET" ? { status: 200, body: messages } : { status: patch, body: null }));

  it("retrouve le message du robot et remplace l'image, sans rien poster", async () => {
    const m = salon([{ ...mien("666677778888999901", "marche-offre-54.png"), author: { id: JOUEUR } }, mien("666677778888999902", "marche-offre-540.png"), mien(MESSAGE, "marche-offre-54.png")]);
    expect(await (await marcheAnnonce(annonceReq(REFAIRE), m.deps)).json()).toEqual({ ok: true, refait: true });
    expect(m.appels.map((a) => a.method)).toEqual(["GET", "PATCH"]);
    expect(m.appels[1]!.path).toBe(`/channels/${SALON}/messages/${MESSAGE}`);
    expect(m.appels[1]!.call!.body).not.toHaveProperty("nonce");
    expect([...m.appels[1]!.call!.files![0]!.bytes]).toEqual([...PNG]);
  });

  it("ne touche à rien si l'objet n'est plus en vente ou si le message a été retiré ; un salon illisible n'est pas « retiré »", async () => {
    const fermee = monde({ marche_message_voir: { ok: true, ouverte: false, poste: true } });
    expect(await (await marcheAnnonce(annonceReq(REFAIRE), fermee.deps)).json()).toEqual({ ok: true, refait: true });
    expect(fermee.appels).toEqual([]);
    const retire = salon([mien("666677778888999902", "marche-offre-55.png")]);
    expect(await (await marcheAnnonce(annonceReq(REFAIRE), retire.deps)).json()).toEqual({ ok: true, refait: true, introuvable: true });
    expect(retire.appels.map((a) => a.method)).toEqual(["GET"]);
    expect(await (await marcheAnnonce(annonceReq(REFAIRE), salon([]).deps)).json()).toEqual({ ok: false, error: "historique" });
    expect(await (await marcheAnnonce(annonceReq(REFAIRE), salon([mien(MESSAGE, "marche-offre-54.png")], 403).deps)).json()).toEqual({ ok: false, error: "discord", statut: 403 });
  });

  it("une fonction d'avant, qui répond « ok » sans refaire, ne passe pas pour faite", async () => {
    const robot = (corps: unknown) => robotDuMarche({ url: "https://p.supabase.co", key: "k", salon: SALON, fetch: (async () => new Response(JSON.stringify(corps))) as unknown as typeof fetch });
    const a = { sorte: "offre", id: 54, prix: 1800 } as AnnonceDuMarche;
    expect((await robot({ ok: true }).refaire(a, PNG, "x")).etat).toBe("refuse");
    expect((await robot({ ok: true, refait: true }).refaire(a, PNG, "x")).etat).toBe("poste");
    expect((await robot({ ok: false, error: "historique" }).refaire(a, PNG, "x")).etat).toBe("refuse");
  });
});

describe("l'effacement", () => {
  const messages = [54, 55, 56].map((id) => ({ sorte: "offre", id, salon: SALON, message: `66667777888899990${id}` }));
  it("note les messages effacés, même à la main, et garde pour plus tard ceux que Discord n'a pas effacés", async () => {
    const m = monde({ marche_messages_a_effacer: { ok: true, messages }, marche_message_efface: { ok: true } }, (_, path) => ({ status: path.endsWith("55") ? 404 : path.endsWith("56") ? 500 : 204, body: null }));
    expect(await (await marcheTic(m.deps)).json()).toEqual({ ok: true });
    await m.finir();
    expect(m.rpc.filter((r) => r.name === "marche_message_efface").map((r) => r.args["p_id"])).toEqual([54, 55]);
  });
});

describe("les boutons", () => {
  const clic = (over: Record<string, unknown> = {}) => ({ guild_id: GUILD, application_id: APP, token: "jeton", member: { user: { id: JOUEUR } }, ...over });
  const OBJET = { ok: true, emplacement: "tete", objet: "casque-or", prix: 1800 };

  it("« Acheter » ne paie rien : il montre l'objet et le prix à l'acheteur seul", async () => {
    const m = monde({ discord_offre: OBJET });
    expect(await (await marcheInteraction(clic(), "marche:acheter:54", NOW, m.deps)).json()).toEqual({ type: 5, data: { flags: 64 } });
    await m.finir();
    expect(m.rpc).toEqual([{ name: "discord_offre", args: { p_discord_id: JOUEUR, p_id: 54 } }]);
    expect(plain(String(m.reponses[0]!["content"]))).toBe("Acheter **Casque du chevalier d'or** pour **1 800 statères** ?");
    expect(JSON.stringify(m.reponses[0])).toContain("marche:payer:54");
  });

  it("« Payer » achète, retire les boutons et efface l'image", async () => {
    const m = monde({ discord_acheter_offre: OBJET, marche_messages_a_effacer: { ok: true, messages: [{ sorte: "offre", id: 54, salon: SALON, message: MESSAGE }] }, marche_message_efface: { ok: true } });
    expect(await (await marcheInteraction(clic(), "marche:payer:54", NOW, m.deps)).json()).toEqual({ type: 6 });
    await m.finir();
    expect(m.reponses).toEqual([{ content: "**Casque du chevalier d'or** est dans votre vestiaire.", components: [], allowed_mentions: { parse: [] } }]);
    expect(m.appels).toEqual([{ method: "DELETE", path: `/channels/${SALON}/messages/${MESSAGE}`, call: undefined }]);
  });

  it("garde « Payer » quand le serveur n'a pas répondu, et dit chaque refus en mots", async () => {
    const m = monde();
    await marcheInteraction(clic(), "marche:payer:54", NOW, m.deps);
    await m.finir();
    expect(m.reponses).toEqual([{ content: MARCHE_MESSAGES.doute, allowed_mentions: { parse: [] } }]);
    expect(plain(refusEnMots({ error: "solde_insuffisant", manque: 1200 }))).toBe("Il vous manque 1 200 statères.");
    expect(refusEnMots({ error: "offre_fermee" })).toContain("plus en vente");
    expect(refusEnMots({ error: "inconnu" })).toContain("sur le site");
  });

  it("n'achète rien hors du serveur du clan, trop tard, ou avec un bouton mal formé ; « Annuler » n'appelle rien", async () => {
    const cas: [Record<string, unknown>, string, number][] = [[clic({ guild_id: "1" }), "marche:payer:54", NOW], [clic(), "marche:payer:54", NOW - 5], [clic(), "marche:payer:0", NOW], [clic(), "marche:payer:54 or 1", NOW], [clic(), "marche:annuler:54", NOW]];
    for (const [i, id, le] of cas) {
      const m = monde({ discord_acheter_offre: OBJET });
      await marcheInteraction(i, id, le, m.deps);
      await m.finir();
      expect(m.rpc, id).toEqual([]);
    }
  });
});

describe("la clé de service et les portes", () => {
  it("n'est reconnue que si le serveur la laisse lire, et la porte refuse sans elle", async () => {
    const cles: string[] = [];
    const fetcher = (async (_u: string, init: RequestInit) => {
      const cle = (init.headers as Record<string, string>)["apikey"]!;
      cles.push(cle);
      return cle.startsWith("sb_secret") ? new Response('{"ok":true}') : new Response('{"code":"42501"}', { status: 401 });
    }) as unknown as typeof fetch;
    const deps = liveDeps({ get: (n) => (n === "SUPABASE_URL" ? "https://p.supabase.co" : undefined) }, fetcher);
    expect(await deps.cleDeService!("sb_secret_abcdefghijklmnop")).toBe(true);
    expect(await deps.cleDeService!("sb_publishable_abcdefghijkl")).toBe(false);
    expect(await deps.cleDeService!("courte")).toBe(false);
    expect(cles).toHaveLength(2);
    const enPanne = liveDeps({ get: (n) => (n === "SUPABASE_URL" ? "https://p.supabase.co" : undefined) }, (async () => new Response("", { status: 500 })) as unknown as typeof fetch);
    expect(await enPanne.cleDeService!("sb_secret_abcdefghijklmnop")).toBeNull();
    expect((await handle(annonceReq(OFFRE, "sb_publishable_abcdefghijkl"), deps)).status).toBe(401);
  });
});

describe("l'envoi par la GitHub Action", () => {
  const annonce: AnnonceDuMarche = { sorte: "offre", id: 54, emplacement: "tete", objet: "casque-or", nomObjet: "Casque du chevalier d'or", rarete: "legendaire", prix: 1800, prixBoutique: 2500, enRayon: false, compte: 7, nom: "Brennos", discord: "brennos", le: "2026-12-26T18:00:00.000Z" };
  const image: ImageDuMarche = { sorte: "offre", nom: "Brennos", discord: "brennos", annonces: [annonce] };
  const envoyer = async (envoi: EnvoiDuRobot) => {
    const lien = vi.fn(async () => new Response(null, { status: 204 }));
    const dessins = vi.fn(async () => ({ png: PNG as unknown as Buffer, alt: "x" }));
    const r = await sendMarche({ link: "https://discord.com/api/webhooks/1/x", image, renderImage: dessins, siteUrl: "https://x.test", robot: { poster: async () => envoi, refaire: async () => ({ etat: "poste" as const }), ranger: async () => true }, fetch: lien as unknown as typeof fetch, log: () => undefined });
    return [r, lien.mock.calls.length, dessins.mock.calls.length];
  };

  it("passe par le robot ; refusé, par le lien du salon ; en panne, attend, sans risquer un doublon", async () => {
    expect(await envoyer({ etat: "poste" })).toEqual([true, 0, 1]);
    expect(await envoyer({ etat: "refuse", raison: "r" })).toEqual([true, 1, 1]);
    expect(await envoyer({ etat: "panne", raison: "r" })).toEqual([false, 0, 1]);
  });

  it("lit la réponse de la fonction, et tait le prix d'une demande", async () => {
    const recus: FormData[] = [];
    const robot = (reponse: () => Response) =>
      robotDuMarche({ url: "https://p.supabase.co/", key: "k", salon: SALON, fetch: (async (_u: string, init: RequestInit) => (recus.push(init.body as FormData), reponse())) as unknown as typeof fetch });
    const etat = async (corps: unknown, status = 200) => (await robot(() => new Response(JSON.stringify(corps), { status })).poster(annonce, PNG, "x")).etat;
    expect(await etat({ ok: true })).toBe("poste");
    expect(await etat({ ok: false, error: "cle" }, 401)).toBe("refuse");
    expect(await etat("Adresse inconnue.", 404)).toBe("refuse");
    expect(await etat({ ok: false, error: "discord", statut: 403 })).toBe("refuse");
    expect(await etat({ ok: false, error: "discord", statut: 400 })).toBe("refuse");
    expect(await etat({ ok: false, error: "discord", statut: null })).toBe("panne");
    expect(await etat({ ok: false, error: "serveur" }, 503)).toBe("panne");
    await robot(() => new Response('{"ok":true}')).poster({ ...annonce, sorte: "demande" }, PNG, "x");
    expect(JSON.parse(String(recus.at(-1)!.get("annonce")))["prix"]).toBeNull();
    expect((await robotDuMarche({ url: "https://p", key: "k", salon: null, fetch }).poster(annonce, PNG, "x")).etat).toBe("refuse");
  });

  it("demande à Discord le numéro du salon", async () => {
    const repond = (r: Response) => (async () => r) as unknown as typeof fetch;
    expect(await salonDuLien("https://l", repond(new Response(JSON.stringify({ channel_id: SALON }))))).toBe(SALON);
    expect(await salonDuLien("https://l", repond(new Response("{}", { status: 404 })))).toBeNull();
  });
});
