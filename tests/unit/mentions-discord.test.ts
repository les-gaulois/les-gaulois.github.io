import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { imageMessage, postWithImage, textMessage } from "../../src/lib/discord-post";
import { avecMentions, mentionsDuPassage } from "../../src/lib/mentions-discord";
import { empreinte } from "../../src/lib/gaulois-joueurs";
import { annonceMessage, lireAnnonce } from "../../supabase/functions/code-discord/marche";

const A = "111111111111111111";
const B = "222222222222222222";
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SECRET_KEY: "cle" };

describe("les mentions sur Discord", () => {
  it("demande les joueurs par empreinte et garde l'ordre du message, chacun une fois", async () => {
    const vus: unknown[] = [];
    const de = mentionsDuPassage(ENV, () => undefined, async (_u, _k, sorte, cles) => {
      vus.push([sorte, cles]);
      return { ok: true, mentions: { [empreinte("b")]: [B], [empreinte("a")]: [A, "pas-un-numero"] } };
    });
    expect(await de("joueurs", ["a", null, "b", "a"])()).toEqual([A, B]);
    expect(vus).toEqual([["joueurs", [empreinte("a"), empreinte("b")]]]);
  });

  it("sans réglage, sans joueur ou en panne : pas de mention, et rien de secret au journal", async () => {
    const lignes: string[] = [];
    const casse = async () => {
      throw Object.assign(new Error(`cle ${A}`), { code: "PGRST202" });
    };
    expect(await mentionsDuPassage({}, () => undefined, casse)("casino", [1])()).toEqual([]);
    expect(await mentionsDuPassage(ENV, (l) => lignes.push(l), casse)("casino", [])()).toEqual([]);
    expect(await mentionsDuPassage(ENV, (l) => lignes.push(l), casse)("casino", [1])()).toEqual([]);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).not.toMatch(/cle |1{10}/);
  });

  it("n'autorise que les joueurs écrits, et tient dans la limite de Discord", () => {
    expect(avecMentions({ allowed_mentions: { parse: [] } }, [])).toEqual({ allowed_mentions: { parse: [] } });
    expect(avecMentions(textMessage("https://site", "Bravo"), [A, B])).toMatchObject({ content: `Bravo\n<@${A}> <@${B}>`, allowed_mentions: { parse: [], users: [A, B] } });
    const long = avecMentions({ content: "x".repeat(1970) }, [A, B]) as { content: string; allowed_mentions: { users: string[] } };
    expect(long.content.length).toBeLessThanOrEqual(2000);
    expect(long.allowed_mentions.users).toEqual([A]);
  });

  it("part avec l'image comme avec le texte de secours", async () => {
    const corps: Record<string, unknown>[] = [];
    const envoyer = (casse: boolean) =>
      postWithImage({
        link: "https://discord.test/x",
        label: "Essai",
        text: textMessage("https://site", "Secours"),
        image: async () => {
          if (casse) throw new Error("non");
          return { payload: imageMessage("https://site", { alt: "a", filename: "a.png" }, []), png: new Uint8Array([1]), filename: "a.png" };
        },
        mentions: async () => [A],
        fetch: (async (_url: string, init: RequestInit) => {
          corps.push(JSON.parse(init.body instanceof FormData ? String(init.body.get("payload_json")) : String(init.body)) as Record<string, unknown>);
          return new Response(null, { status: 204 });
        }) as unknown as typeof fetch,
        log: () => undefined,
      });
    await envoyer(false);
    await envoyer(true);
    expect(corps.map((c) => c["content"])).toEqual([`<@${A}>`, `Secours\n<@${A}>`]);
    for (const c of corps) expect(c["allowed_mentions"]).toEqual({ parse: [], users: [A] });
  });

  it("le robot du marché mentionne le vendeur au-dessus de l'image, ou personne", () => {
    const base = { sorte: "offre", id: 4, salon: B, prix: 100, alt: "x" };
    expect(annonceMessage(lireAnnonce({ ...base, mention: A })!)).toMatchObject({ allowed_mentions: { parse: [], users: [A] }, components: [{ type: 10, content: `<@${A}>` }, { type: 12 }, { type: 1 }] });
    for (const mention of [undefined, null, "@everyone"]) expect(annonceMessage(lireAnnonce({ ...base, mention })!)).toMatchObject({ allowed_mentions: { parse: [] }, components: [{ type: 12 }, { type: 1 }] });
  });

  it("jamais sur une victoire ni sur un score d'utilité : choix du pilote, 27 décembre 2026", () => {
    for (const f of ["scripts/envoyer-victoires.ts", "src/lib/victoires-discord.ts", "src/lib/victoires-utilite.ts"]) expect(readFileSync(f, "utf8"), f).not.toMatch(/mentions-discord|mentionsDe/);
  });
});
