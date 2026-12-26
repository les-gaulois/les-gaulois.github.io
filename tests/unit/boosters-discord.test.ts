/** Les boosters sur Discord, côté robot : le panneau, ses boutons, le message privé du lundi et leurs images. */
import { describe, expect, it } from "vitest";
import { ecrirePng, lirePng } from "../../supabase/functions/code-discord/billets.ts";
import { BOOSTERS_BOUTONS, BOOSTERS_EMOJIS, BOOSTERS_MAX, BOOSTERS_MESSAGES, boostersCommand, boostersInteraction, boostersMessage, confirmerMessage, etalMessage, gainMessage, lireBoosters, lireLeClic, lireMesBoosters, lireRappels, listeMessage, panneauMessage, RAPPEL, rappelMessage, rappelsTic, SORTES, titreDuRappel } from "../../supabase/functions/code-discord/boosters.ts";
import { TENUE_DE_DEPART } from "../../supabase/functions/code-discord/gaulois.ts";
import { handle, parseCommandes, type Deps, type DiscordReply } from "../../supabase/functions/code-discord/index.ts";
import { EMOJIS_DES_BOOSTERS } from "../../src/lib/emojis-discord";
import { CARTE_D_OBJET, objetCard, objetsDesBoosters } from "../../src/lib/boosters-objets";
import { NOMBRES_DES_RAPPELS, PANNEAU, PANNEAU_ALT, panneauCard, rappelCard } from "../../src/lib/boosters-discord";
import { commandImages, commandIndex } from "../../src/lib/commandes-discord";
import type { Measure } from "../../src/lib/gazette-image";

type Loose = Record<string, unknown>;
const GUILD = "111111111111111111";
const APP = "222233334444555566";
const JOUEUR = "333333333333333333";
const SALON = "444444444444444444";
const CLIC = "777777777777777777";
const NOW = 1_798_000_000;
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const mesure: Measure = (texte, _police, taille) => texte.length * taille * 0.6;

function monde(o: { rpc?: (name: string, args: Loose) => Loose | null; discord?: (path: string) => DiscordReply | null; image?: Uint8Array<ArrayBuffer> | null; gif?: Uint8Array<ArrayBuffer> | null; index?: boolean; robot?: boolean } = {}) {
  const vu = { rpc: [] as { name: string; args: Loose }[], discord: [] as { path: string; body: Loose; files: number }[], hooks: [] as Loose[], logs: [] as string[], taches: [] as Promise<unknown>[] };
  const deps = {
    guildId: GUILD,
    botId: APP,
    projectUrl: "https://abcdefghijklmnopqrst.supabase.co",
    nowSeconds: () => NOW,
    rpc: async (name: string, args: Loose) => (vu.rpc.push({ name, args }), o.rpc?.(name, args) ?? null),
    discord: async (_m: string, path: string, call?: { body?: unknown; files?: unknown[] }) => (vu.discord.push({ path, body: (call?.body ?? {}) as Loose, files: call?.files?.length ?? 0 }), o.discord ? o.discord(path) : { status: 200, body: { id: SALON } }),
    webhook: async (_m: string, _p: string, call?: { body?: unknown }) => (vu.hooks.push(call?.body as Loose), { status: 200, body: null }),
    commandes: async () => (o.index === false ? null : { boosters: { image: "/commandes/boosters.png", alt: PANNEAU_ALT, gif: "/commandes/boosters.gif?v=aaaaaaaaaaaa" }, rappels: NOMBRES_DES_RAPPELS.map((nombre) => ({ nombre, image: `/commandes/rappel-${nombre}.png`, alt: "x" })), objets: { "tete/bob": { nom: "Bob", image: "/commandes/objet-tete-bob.png?v=aaaaaaaaaaaa" } }, emojis: [] }),
    siteImage: async (path: string) => (path.includes(".gif") ? (o.gif ?? null) : o.image === undefined ? PNG : o.image),
    botAccepted: async () => o.robot ?? true,
    background: (t: Promise<unknown>) => void vu.taches.push(t),
    sleep: async () => undefined,
    log: (m: string) => void vu.logs.push(m),
  } as unknown as Deps;
  return { deps, vu, fini: () => Promise.all(vu.taches) };
}
const clic = (custom_id: string, o: Loose = {}) => ({ id: CLIC, type: 3, guild_id: GUILD, application_id: APP, token: "jeton", data: { custom_id }, member: { user: { id: JOUEUR } }, ...o });
const corps = async (r: Response) => (await r.json()) as { type: number; data?: { content?: string; flags?: number } };
const texte = (m: unknown) => JSON.stringify(m);
const SEMAINE = { ok: true, tirage: "2026-12-29", or_billets: 5, boosters: [{ jour: "2026-12-24", ouvert: true, billets: 7, ticket_or: false }, { jour: "2026-12-25", ouvert: true, billets: 4, ticket_or: true }, { jour: "2026-12-26", ouvert: false, billets: null, ticket_or: null }] };

const MES = { ok: true, pass: 2, loterie: 3, offerts: { surprise: 9, familiers: 1 }, prix: { surprise: 200, stateres: 200, fanions: 400, cadres: 400, effets: 400, familiers: 1000, bannieres: 1000, modeles: 1600 }, solde: 1240, essai: false };
const GAIN = { ok: true, sorte: "surprise", offert: true, gain: { genre: "tete", chose: "bob", rarete: "commun", double: true }, palier: null, insigne: false, reste: 8, solde: 1240 };

describe("tous les boosters", () => {
  const mes = lireMesBoosters(MES)!;
  it("la liste a un bouton par sorte qui attend, cinq au plus par rangée", () => {
    const m = texte(listeMessage(mes, CLIC));
    for (const mot of ["Pass : 2", "Loterie : 3", "Surprise : 9", "Familiers : 1"]) expect(m).toContain(mot);
    expect(m).not.toContain("Statères :");
    const tout = listeMessage({ ...mes, offerts: { surprise: 1, stateres: 1, familiers: 1, bannieres: 1, modeles: 1 } }, CLIC) as { components: { components: { type: number; components?: Loose[] }[] }[] };
    const rangees = tout.components[0]!.components.filter((c) => c.type === 1).map((c) => c.components!);
    expect(rangees.map((x) => x.length)).toEqual([5, 2]);
    const ids = rangees.flat().map((b) => b["custom_id"] as string);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id.length).toBeLessThanOrEqual(100);
    expect(texte(listeMessage({ ...mes, pass: 0, loterie: 0, offerts: {} }, CLIC))).toContain("Tout est ouvert");
  });
  it("l'étal grise ce qui est trop cher, et ouvre d'abord un booster offert", () => {
    const m = texte(etalMessage(mes, CLIC));
    expect(m).toContain("Surprise : offert");
    expect(m).toContain('"label":"Uniques : 1\u00a0600","custom_id":"boosters:choix:modeles","disabled":true');
    expect(m).toContain('"label":"Cadres : 400","custom_id":"boosters:choix:cadres"}');
    expect(m).toContain("En gris : pas assez de statères.");
    expect(texte(confirmerMessage(mes, "cadres", CLIC))).toContain("Booster des cadres pour 400 statères ?\\nIl t'en restera 840.");
    expect(texte(confirmerMessage(mes, "modeles", CLIC))).not.toContain("boosters:paie");
  });
  it("dit ce que le booster a donné : un double, des statères, une part rendue, un palier, un objet sans image", () => {
    const objets = { "tete/bob": { nom: "Bob", image: "/commandes/objet-tete-bob.png?v=aaaaaaaaaaaa" } };
    expect(texte(gainMessage(GAIN, CLIC, objets))).toContain("Tu l'avais déjà");
    expect(texte(gainMessage(GAIN, CLIC, objets))).toContain("Bob, commun.");
    expect(texte(gainMessage({ ...GAIN, sorte: "stateres", gain: { stateres: 60, rendu: false } }, CLIC, objets))).toContain("## 60 statères");
    expect(texte(gainMessage({ ...GAIN, sorte: "modeles", gain: { stateres: 480, rendu: true } }, CLIC, objets))).toContain("rend une part de son prix");
    expect(texte(gainMessage({ ...GAIN, sorte: "pass", palier: 30, insigne: true }, CLIC, objets))).toContain("Booster du pass, palier 30");
    expect(texte(gainMessage(GAIN, CLIC, {}))).toContain("dans ton vestiaire");
  });
  it("n'accepte que les boutons connus, bien formés", () => {
    for (const bon of ["boosters:liste", "boosters:etal", `boosters:ouvre:pass:${CLIC}`, "boosters:choix:effets", `boosters:paie:modeles:1600:${CLIC}`]) expect(lireLeClic(bon), bon).not.toBeNull();
    for (const faux of ["boosters:ouvre:pass", `boosters:paie:pass:200:${CLIC}`, `boosters:paie:surprise:0:${CLIC}`, "boosters:choix:toString", "boosters:choix:loterie", `boosters:ouvre:surprise:${CLIC}:x`]) expect(lireLeClic(faux), faux).toBeNull();
  });
  it("chaque bouton a son petit paquet, déposé chez Discord", () => {
    expect(EMOJIS_DES_BOOSTERS.map((e) => e.name).sort()).toEqual([...BOOSTERS_EMOJIS].sort());
    for (const e of BOOSTERS_EMOJIS) expect(e).toMatch(/^[a-z_]{2,32}$/);
    expect(Object.keys(SORTES)).toHaveLength(8);
  });
});

describe("les billets montrés au joueur", () => {
  it("compte les billets ouverts, ticket d'or compris, et ne dit rien du booster fermé", () => {
    const m = texte(boostersMessage(lireBoosters(SEMAINE)!));
    expect(m).toContain("## 16 billets pour mardi\\njeudi : **7 billets**\\nvendredi : **9 billets**, ticket d'or !\\nsamedi : fermé");
    expect(m).toContain(BOOSTERS_BOUTONS.suite);
    expect(m).toContain("/village#sentier");
    expect((boostersMessage(lireBoosters(SEMAINE)!)["flags"] as number) & 64).toBe(64);
  });
  it("n'offre plus d'ouvrir quand tout est ouvert, ni sans booster", () => {
    const ouverts = { ...SEMAINE, boosters: SEMAINE.boosters.slice(0, 1) };
    expect(texte(boostersMessage(lireBoosters(ouverts)!))).not.toContain(BOOSTERS_BOUTONS.suite);
    expect(texte(boostersMessage(lireBoosters({ ...SEMAINE, boosters: [] })!))).toContain("Pas encore de booster");
    expect(lireBoosters({ ...SEMAINE, tirage: "mardi" })).toBeNull();
  });
});

describe("les boutons", () => {
  it("« Ouvrir mes boosters » montre ce qui attend, à qui a cliqué seulement", async () => {
    const { deps, vu, fini } = monde({ rpc: () => MES });
    expect(await corps(await boostersInteraction(clic(BOOSTERS_BOUTONS.ouvrir), NOW, deps))).toEqual({ type: 5, data: { flags: 64 } });
    await fini();
    expect(vu.rpc).toEqual([{ name: "discord_mes_boosters", args: { p_discord_id: JOUEUR } }]);
    expect(texte(vu.hooks[0])).toContain("15 boosters t'attendent");
  });
  it("ouvre un booster offert avec la clé de son bouton, et montre l'image de l'objet", async () => {
    const { deps, vu, fini } = monde({ rpc: () => GAIN });
    expect(await corps(await boostersInteraction(clic(`boosters:ouvre:surprise:${SALON}`), NOW, deps))).toEqual({ type: 6 });
    await fini();
    expect(vu.rpc).toEqual([{ name: "discord_ouvrir_booster", args: { p_discord_id: JOUEUR, p_sorte: "surprise", p_prix: null, p_cle: SALON } }]);
    const m = texte(vu.hooks[0]);
    expect(m).toContain("https://les-gaulois.github.io/commandes/objet-tete-bob.png?v=aaaaaaaaaaaa");
    // Le bouton suivant porte une clé neuve, celle de ce clic.
    expect(m).toContain(`boosters:ouvre:surprise:${CLIC}`);
  });
  it("un achat passe par une confirmation, et paie le prix vu", async () => {
    const { deps, vu, fini } = monde({ rpc: (n) => (n === "discord_mes_boosters" ? MES : { ...GAIN, sorte: "cadres", offert: false, reste: 0 }) });
    await boostersInteraction(clic("boosters:choix:cadres"), NOW, deps);
    await fini();
    expect(vu.rpc.map((x) => x.name)).toEqual(["discord_mes_boosters"]);
    const oui = `boosters:paie:cadres:400:${CLIC}`;
    expect(texte(vu.hooks[0])).toContain(oui);
    await boostersInteraction(clic(oui), NOW, deps);
    await fini();
    expect(vu.rpc[1]?.args).toEqual({ p_discord_id: JOUEUR, p_sorte: "cadres", p_prix: 400, p_cle: CLIC });
    expect(texte(vu.hooks[1])).toContain("Acheter un autre booster");
  });
  it("une réponse perdue garde le même bouton, avec la même clé : rien ne se paie deux fois", async () => {
    const { deps, vu, fini } = monde({ rpc: () => null });
    const oui = `boosters:paie:cadres:400:${SALON}`;
    await boostersInteraction(clic(oui), NOW, deps);
    await fini();
    expect(texte(vu.hooks[0])).toContain(oui);
    expect(texte(vu.hooks[0])).toContain("peut-être déjà ouvert");
  });
  it("« Ouvrir le suivant » remplace son message ; en message privé, Discord donne le joueur sans serveur", async () => {
    const { deps, vu, fini } = monde({ rpc: () => SEMAINE });
    const prive = { guild_id: undefined, member: undefined, user: { id: JOUEUR } };
    expect(await corps(await boostersInteraction(clic(BOOSTERS_BOUTONS.suite, prive), NOW, deps))).toEqual({ type: 6 });
    await fini();
    expect(vu.rpc[0]?.args["p_discord_id"]).toBe(JOUEUR);
  });
  it("note le rappel avec l'adresse du robot, et l'arrête", async () => {
    const { deps, vu, fini } = monde({ rpc: (_n, a) => ({ ok: true, actif: a["p_actif"], deja: false }) });
    await boostersInteraction(clic(BOOSTERS_BOUTONS.prevenir), NOW, deps);
    await boostersInteraction(clic(BOOSTERS_BOUTONS.arreter), NOW, deps);
    await fini();
    expect(vu.rpc.map((r) => r.args["p_actif"])).toEqual([true, false]);
    expect(vu.rpc[0]?.args["p_reveil"]).toBe("https://abcdefghijklmnopqrst.supabase.co/functions/v1/code-discord/rappels/tic");
    expect(texte(vu.hooks)).toContain("C'est noté");
    expect(texte(vu.hooks)).toContain("C'est arrêté");
  });
  it("dit pourquoi quand le compte ne peut pas, et ne fait rien d'un clic tardif ou d'un autre serveur", async () => {
    for (const [error, mot] of [["no_account", BOOSTERS_MESSAGES.noAccount], ["solde_insuffisant", BOOSTERS_MESSAGES.solde.split("\n")[1]!], ["mode_god", "mode d'essai"], ["no_gaulois", BOOSTERS_MESSAGES.noGaulois], ["not_validated", BOOSTERS_MESSAGES.notValidated], ["autre", BOOSTERS_MESSAGES.down]] as const) {
      const { deps, vu, fini } = monde({ rpc: () => ({ ok: false, error }) });
      await boostersInteraction(clic(BOOSTERS_BOUTONS.ouvrir), NOW, deps);
      await fini();
      expect(texte(vu.hooks[0])).toContain(mot);
    }
    const { deps, vu } = monde();
    expect((await corps(await boostersInteraction(clic(BOOSTERS_BOUTONS.ouvrir), NOW - 4, deps))).data?.content).toBe(BOOSTERS_MESSAGES.late);
    expect((await corps(await boostersInteraction(clic(BOOSTERS_BOUTONS.ouvrir, { guild_id: SALON }), NOW, deps))).data?.content).toBe(BOOSTERS_MESSAGES.wrongPlace);
    expect((await corps(await boostersInteraction(clic("boosters:autre"), NOW, deps))).data?.content).toBe(BOOSTERS_MESSAGES.wrongPlace);
    expect(vu.rpc).toEqual([]);
  });
});

describe("/boosters", () => {
  const commande = (permissions = "32") => ({ type: 2, guild_id: GUILD, channel_id: SALON, application_id: APP, token: "jeton", data: { name: "boosters" }, member: { user: { id: JOUEUR }, permissions } });
  it("pose le panneau, l'image jointe", async () => {
    const { deps, vu, fini } = monde({ rpc: () => ({ ok: false, error: "invalid_request" }) });
    expect((await corps(await boostersCommand(commande(), NOW, deps))).type).toBe(5);
    await fini();
    expect(vu.discord.at(-1)).toEqual({ path: `/channels/${SALON}/messages`, body: panneauMessage(PANNEAU_ALT), files: 1 });
    for (const mot of ["Ouvrir mes boosters", "Acheter un booster", "Me prévenir en privé"]) expect(texte(vu.discord.at(-1))).toContain(mot);
    expect(vu.hooks[0]?.["content"]).toBe(BOOSTERS_MESSAGES.posted);
  });
  it("pose le GIF quand il se lit, et l'image fixe si Discord n'en veut pas", async () => {
    const GIF = new Uint8Array([71, 73, 70, 56]);
    const rpc = () => ({ ok: false, error: "invalid_request" });
    const envois = (vu: { discord: { path: string; body: Loose }[] }) => vu.discord.filter((x) => x.path.endsWith("/messages")).map((x) => x.body);
    const bon = monde({ rpc, gif: GIF });
    await boostersCommand(commande(), NOW, bon.deps);
    await bon.fini();
    expect(envois(bon.vu)).toEqual([panneauMessage(PANNEAU_ALT, "boosters.gif")]);
    const lourd = monde({ rpc, gif: GIF, discord: (() => { let n = 0; return (path: string) => ({ status: path.endsWith("/messages") && n++ === 0 ? 413 : 200, body: {} }) as DiscordReply; })() });
    await boostersCommand(commande(), NOW, lourd.deps);
    await lourd.fini();
    expect(envois(lourd.vu)).toEqual([panneauMessage(PANNEAU_ALT, "boosters.gif"), panneauMessage(PANNEAU_ALT)]);
    expect(lourd.vu.hooks[0]?.["content"]).toBe(BOOSTERS_MESSAGES.posted);
  });
  it("si Discord ne répond pas, ne poste rien d'autre et le dit", async () => {
    const m = monde({ rpc: () => ({ ok: false, error: "invalid_request" }), gif: new Uint8Array([71, 73, 70, 56]), discord: (path) => (path.endsWith("/messages") ? null : { status: 200, body: {} }) });
    await boostersCommand(commande(), NOW, m.deps);
    await m.fini();
    expect(m.vu.discord.filter((x) => x.path.endsWith("/messages"))).toHaveLength(1);
    expect(m.vu.hooks[0]?.["content"]).toBe(BOOSTERS_MESSAGES.muet);
  });
  it("refuse qui ne gère pas le serveur, et ne pose rien sans la migration", async () => {
    const { deps, vu, fini } = monde();
    expect((await corps(await boostersCommand(commande("0"), NOW, deps))).data?.content).toBe(BOOSTERS_MESSAGES.notStaff);
    await boostersCommand(commande(), NOW, deps);
    await fini();
    expect(vu.discord).toEqual([]);
    expect(vu.hooks[0]?.["content"]).toBe(BOOSTERS_MESSAGES.noServer);
  });
});

describe("le message privé du lundi", () => {
  const RAPPELS = { ok: true, rappels: [{ discord: JOUEUR, boosters: 3, paliers: 2, offerts: 9, tenue: TENUE_DE_DEPART }], reste: false };
  const fondPng = () => ecrirePng({ largeur: RAPPEL.largeur, hauteur: RAPPEL.hauteur, rgba: new Uint8Array(RAPPEL.largeur * RAPPEL.hauteur * 4).fill(120) });

  it("dit ce qui attend, avec les boutons de la maquette", () => {
    const m = texte(rappelMessage({ boosters: 3, paliers: 2, offerts: 9 }, true));
    expect(m).toContain("3 de loterie, 2 du pass, 9 offerts. Tirage mardi à 21 h 30.");
    for (const mot of ["14 boosters t'attendent", "Ouvrir mes boosters", "Voir mon pass", "Ne plus me prévenir"]) expect(m).toContain(mot);
    const pass = texte(rappelMessage({ boosters: 0, paliers: 1, offerts: 0 }, false));
    expect(pass).toContain("1 booster t'attend");
    expect(pass).toContain("1 du pass.");
    expect(pass).not.toContain("Tirage");
    expect(titreDuRappel(BOOSTERS_MAX + 1)).toBe("Tes boosters t'attendent");
    expect(m).not.toMatch(/perd/);
  });
  it("part avec l'image et le Gaulois du joueur, sans son identifiant au journal", async () => {
    const { deps, vu, fini } = monde({ rpc: (n) => (n === "rappels_a_envoyer" ? RAPPELS : { ok: true }), image: await fondPng() });
    expect(await corps(await rappelsTic(deps))).toEqual({ ok: true });
    await fini();
    expect(vu.discord.map((d) => [d.path, d.files])).toEqual([["/users/@me/channels", 0], [`/channels/${SALON}/messages`, 1]]);
    expect(vu.rpc.map((r) => r.name)).toEqual(["rappels_a_envoyer"]);
    expect(vu.logs.join()).toBe("rappel du lundi : 1 partis, 0 injoignables, 0 ratés");
  });
  it("part en texte si l'image ne se lit pas ; dit à la base ce que Discord a refusé ; ne renvoie pas un envoi incertain", async () => {
    const cas = async (messages: DiscordReply | null) => {
      const m = monde({ rpc: (n) => (n === "rappels_a_envoyer" ? RAPPELS : { ok: true }), discord: (p) => (p.startsWith("/users") ? { status: 200, body: { id: SALON } } : messages) });
      await rappelsTic(m.deps);
      await m.fini();
      expect(m.vu.discord[1]?.files).toBe(0);
      return m.vu.rpc.find((r) => r.name === "rappel_rendu")?.args["p_resultat"];
    };
    expect(await cas({ status: 200, body: {} })).toBeUndefined();
    expect(await cas({ status: 403, body: { code: 50007 } })).toBe("ferme");
    expect(await cas({ status: 429, body: null })).toBe("echec");
    expect(await cas({ status: 502, body: null })).toBeUndefined();
    expect(await cas(null)).toBeUndefined();
  });
  it("ne prend personne à la base si le jeton du robot n'est pas le bon", async () => {
    const { deps, vu } = monde({ robot: false });
    expect(await corps(await rappelsTic(deps))).toMatchObject({ ok: false });
    expect(vu.rpc).toEqual([]);
  });
  it("écarte une entrée mal formée ou vide", () => {
    expect(lireRappels({ ok: true, rappels: [{ discord: "x", boosters: 1, paliers: 0 }, { discord: JOUEUR, boosters: 0, paliers: 0 }] })).toEqual([]);
    expect(lireRappels(null)).toEqual([]);
  });
  it("a sa porte dans la fonction, en POST", async () => {
    const { deps, vu } = monde({ robot: false });
    expect((await handle(new Request("https://x.test/functions/v1/code-discord/rappels/tic", { method: "POST" }), deps)).status).toBe(200);
    expect((await handle(new Request("https://x.test/functions/v1/code-discord/rappels/tic", { method: "GET" }), deps)).status).toBe(405);
    expect(vu.rpc).toEqual([]);
  });
});

describe("les images", () => {
  it("les textes tiennent à gauche des dessins, et le Gaulois dans l'image", () => {
    for (const card of [panneauCard(mesure), ...NOMBRES_DES_RAPPELS.map((n) => rappelCard(n, mesure))]) {
      const dessin = card.dessins![0]!;
      // Le panneau : son titre, centré, tient dans la largeur et reste au-dessus des paquets.
      if (card.height === PANNEAU.height) for (const t of card.texts) {
        expect(t.anchor).toBe("middle");
        expect(mesure(t.text, t.font, t.size)).toBeLessThanOrEqual(card.width - 100);
        expect(t.y).toBeLessThan(Math.min(...card.dessins!.map((d) => d.y)));
      }
      else for (const t of card.texts) expect(t.x + mesure(t.text, t.font, t.size), t.text).toBeLessThanOrEqual(dessin.x);
      expect(dessin.y + dessin.decor.hauteur * dessin.echelle).toBeLessThanOrEqual(card.height);
    }
    const { x, y, echelle } = RAPPEL.gaulois;
    expect(x + 48 * echelle).toBeLessThanOrEqual(RAPPEL.largeur);
    expect(y + 64 * echelle).toBeLessThanOrEqual(RAPPEL.hauteur);
  });
  it("chaque objet a sa carte : le dessin tient à gauche, le nom entier à droite", () => {
    const objets = objetsDesBoosters();
    expect(new Set(objets.map((o) => `${o.genre}/${o.id}`)).size).toBe(objets.length);
    for (const o of objets) {
      const card = objetCard(o, mesure);
      const d = card.dessins![0]!;
      expect(d.x + d.decor.largeur * d.echelle, o.nom).toBeLessThanOrEqual(card.texts[0]!.x);
      expect(d.y + d.decor.hauteur * d.echelle, o.nom).toBeLessThanOrEqual(CARTE_D_OBJET.height);
      expect(card.texts.slice(0, -1).map((t) => t.text).join(" "), o.nom).toBe(o.nom);
    }
  });
  it("l'index du site passe jusqu'à la fonction", async () => {
    const images = commandImages({ tag: "GAL", siteUrl: "https://les-gaulois.github.io", archiveStart: "2025-01-01", records: null, coveredUntil: null, map: null, chapters: [], clans: [], listedAt: null, faceOffs: [] }, mesure);
    const lu = parseCommandes(JSON.parse(JSON.stringify(commandIndex(images, null, "2026-12-26T00:00:00Z"))));
    expect(lu?.boosters?.image).toMatch(/^\/commandes\/boosters\.png\?v=/);
    expect(lu?.rappels?.map((r) => r.nombre)).toEqual([...NOMBRES_DES_RAPPELS]);
    expect(Object.keys(lu?.objets ?? {})).toHaveLength(objetsDesBoosters().length);
    expect(lu?.objets?.["tete/couronne-solstice"]?.image ?? Object.values(lu!.objets!)[0]!.image).toMatch(/^\/commandes\/objet-[a-z]+-[a-z0-9-]+\.png\?v=[0-9a-f]{12}$/);
    expect(await lirePng(PNG)).toBeNull();
  });
});
