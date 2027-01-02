import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { heuresDuSoir } from "../../src/lib/quand-jouer";
import { lirePaysage } from "../../supabase/functions/code-discord/atelier/paysage";
import { lireLeClic, type Loose } from "../../supabase/functions/code-discord/reponses";
import { channelPermissions, parseOverwrites, type Overwrite, type Role } from "../../supabase/functions/code-discord/tickets";
import { coupesChoisies, dansLOrdre, etatDuVocal, oublierLHeure, poserVocaux, quiEstCoupe, reglagesDe, soignerLesVocaux, vocalInteraction, VOCAL_TEXTES as T, vocalTic, type Vocal } from "../../supabase/functions/code-discord/vocal";
import { baseDeTest, discordDe, nouveauMembre } from "./banc-pglite";
import { banc, clic, numero, ROBOT, rpcDe, SERVEUR } from "./robot-banc";

/** « Créer ton vocal » (`code-discord/vocal.ts`, migration 20270102000500) : un faux Discord, les vraies fonctions SQL. */
const [CREER, GENERAL, RAPPORT, CATEGORIE, AUTRE] = [1, 2, 3, 4, 5].map(numero) as [string, string, string, string, string];
const [JOD, ZOE, MAX, LEA] = [11, 12, 13, 14].map(numero) as [string, string, string, string];
const MEMBRE = numero(21);
const [VOIR, CONNECT, PARLER, VIDEO, GERER] = [1n << 10n, 1n << 20n, 1n << 21n, 1n << 9n, 1n << 4n];
const TOUT = ~0n;

const un = (o: Partial<Vocal> = {}): Vocal => ({ salon: numero(90), proprietaire: JOD, pseudo: "Jod", nom: "Team du soir", places: 0, acces: 0, invites: [], coupes: {}, message: null, signature: null, presents: [], ...o });
const ROLES: Role[] = [
  { id: SERVEUR, name: "@everyone", position: 0, permissions: VOIR | CONNECT | PARLER | VIDEO, managed: false } as unknown as Role,
  { id: MEMBRE, name: "Membres [GAL]", position: 1, permissions: 0n, managed: false } as unknown as Role,
];
const CATEGORIE_REGLEE: Overwrite[] = [
  { type: 0, id: SERVEUR, allow: VOIR, deny: 0n },
  { type: 0, id: MEMBRE, allow: VOIR | CONNECT | PARLER, deny: 0n },
];

const [OUTILS, MODERATEUR, STAFF, MUET] = [numero(901), numero(902), numero(903), numero(904)];

describe("les droits d'un vocal", () => {
  const peut = (v: Vocal, joueur: string, droit: bigint, roles: string[] = []): boolean => {
    const reglages = parseOverwrites(reglagesDe(v, CATEGORIE_REGLEE, SERVEUR, ROBOT, TOUT).map((o) => ({ ...o })));
    return (channelPermissions(SERVEUR, ROLES, roles, joueur, reglages) & droit) !== 0n;
  };
  it("ouvert : tout le monde entre ; fermé : seulement le propriétaire, les invités et le robot, même si un rôle l'autorisait", () => {
    expect([peut(un(), ZOE, CONNECT), peut(un(), ZOE, CONNECT, [MEMBRE])]).toEqual([true, true]);
    for (const acces of [1, 2] as const) {
      const v = un({ acces, invites: [MAX] });
      expect([ZOE, MAX, JOD, ROBOT].map((j) => peut(v, j, CONNECT, [MEMBRE]))).toEqual([false, true, true, true]);
      // Il reste visible : on voit qu'il existe, et comment y entrer.
      expect(peut(v, ZOE, VOIR)).toBe(true);
    }
  });
  it("couper pour tout le monde épargne le propriétaire ; couper un joueur n'en touche pas un autre", () => {
    const tous = un({ coupes: { tous: [0] } });
    expect([ZOE, JOD].map((j) => peut(tous, j, PARLER, [MEMBRE]))).toEqual([false, true]);
    const un1 = un({ coupes: { [ZOE]: [0, 1] } });
    expect([peut(un1, ZOE, PARLER), peut(un1, ZOE, VIDEO), peut(un1, ZOE, CONNECT), peut(un1, MAX, PARLER)]).toEqual([false, false, true, true]);
    expect(peut(un({ coupes: { [JOD]: [0] } }), JOD, PARLER)).toBe(true);
  });
  it("ne donne ni ne refuse que ce que le robot a lui-même, et personne d'autre n'écrit la ligne sous le vocal", () => {
    const r = reglagesDe(un({ acces: 1 }), CATEGORIE_REGLEE, SERVEUR, ROBOT, VOIR | CONNECT);
    for (const o of r) expect((BigInt(o.allow) | BigInt(o.deny)) & ~(VOIR | CONNECT)).toBe(0n);
    expect(peut(un(), ZOE, 1n << 48n, [MEMBRE])).toBe(false);
    expect(peut(un(), JOD, GERER)).toBe(false);
  });
  it("lit la fenêtre « Couper » : ni le propriétaire ni le robot, et les mots du panneau", () => {
    const coupes = coupesChoisies({ micro: [ZOE, JOD, ROBOT], video: [], sons: [ZOE], tous: ["1", "9"] }, JOD, ROBOT);
    expect(coupes).toEqual({ [ZOE]: [0, 2], tous: [1] });
    expect(quiEstCoupe(coupes)).toBe(`Micro : <@${ZOE}>. Vidéo : tout le monde. Soundboard : <@${ZOE}>.`);
    expect(quiEstCoupe({})).toBe("Personne n'est coupé.");
  });
});

describe("la liste des vocaux", () => {
  it("dit comment on entre et combien ils sont, « Complet » seul quand il est plein", () => {
    expect([un(), un({ presents: [JOD] }), un({ presents: [JOD, ZOE, MAX] }), un({ acces: 1, places: 3, presents: [JOD] }), un({ acces: 2 }), un({ acces: 2, places: 2, presents: [JOD, ZOE] })].map(etatDuVocal)).toEqual([
      "Ouvert à tous",
      "Ouvert à tous, 1 présent",
      "Ouvert à tous, 3 présents",
      "Sur demande, 1 sur 3",
      "Avec un code",
      "Complet",
    ]);
  });
  it("les ouverts d'abord, les complets en dernier", () => {
    const l = [un({ nom: "plein", places: 2, presents: [JOD, ZOE] }), un({ nom: "code", acces: 2 }), un({ nom: "ouvert" }), un({ nom: "demande", acces: 1 })];
    expect(dansLOrdre(l).map((v) => v.nom)).toEqual(["ouvert", "demande", "code", "plein"]);
  });
  it("l'heure du soir où le clan joue le plus, jamais l'après-midi, et rien s'il manque des parties", () => {
    const grid = Array.from({ length: 7 }, (_, j) => Array.from({ length: 24 }, (_, h) => (h === 15 ? 99 : h === 18 + (j % 6) ? 12 : 1)));
    expect(heuresDuSoir({ grid } as never)).toEqual([18, 19, 20, 21, 22, 23, 18]);
    expect(heuresDuSoir({ grid: grid.map((l, j) => (j === 3 ? l.map(() => 1) : l)) } as never)).toBeNull();
    expect(heuresDuSoir(null)).toBeNull();
  });
});

describe("avec un faux Discord et un vrai Postgres", () => {
  let db: PGlite;
  /** Où est chaque joueur. */
  let ou: Map<string, string>;
  let refus: (methode: string, chemin: string) => number | undefined;
  let base: number;
  /** Les rôles de chaque joueur. */
  let portes: Map<string, string[]>;

  const sql = async <R>(texte: string, params: unknown[] = []): Promise<R> => (await db.query<{ r: R }>(texte, params)).rows[0]!.r;
  const monde = (o: { peut?: bigint; images?: boolean } = {}) => {
    const b = banc(rpcDe(db), {
      discord: (m, c, body) => {
        const non = refus(m, c);
        if (non) return { status: non };
        if (m === "GET" && c === `/channels/${CATEGORIE}`) return { status: 200, body: { id: CATEGORIE, type: 4, permission_overwrites: [...CATEGORIE_REGLEE, { type: 0, id: MUET, allow: 0n, deny: PARLER }].map((x) => ({ id: x.id, type: x.type, allow: String(x.allow), deny: String(x.deny) })) } };
        if (m === "GET" && c.endsWith("/roles")) return { status: 200, body: [
            { id: SERVEUR, name: "@everyone", position: 0, permissions: String(VOIR | CONNECT | PARLER | VIDEO) },
            { id: OUTILS, name: "Le Gaulois (outils)", position: 5, permissions: String(o.peut ?? (1n << 50n) - 1n - 8n) },
            { id: MODERATEUR, name: "Modérateur", position: 4, permissions: String(1n << 2n) },
            { id: STAFF, name: "🛡️ Staff", position: 4, permissions: "0" },
            { id: MUET, name: "Muet", position: 4, permissions: "0" },
          ] };
        const etat = /\/voice-states\/([0-9]+)$/.exec(c);
        if (m === "GET" && etat) return ou.has(etat[1]!) ? { status: 200, body: { channel_id: ou.get(etat[1]!) } } : { status: 404, body: { code: 10065 } };
        const membre = /\/members\/([0-9]+)$/.exec(c);
        if (m === "GET" && membre) return { status: 200, body: { roles: membre[1] === ROBOT ? [OUTILS] : (portes.get(membre[1]!) ?? []), user: { id: membre[1], global_name: `Gaulois ${membre[1]!.slice(-2)}` } } };
        if (m === "PATCH" && membre) {
          if (body["channel_id"]) ou.set(membre[1]!, String(body["channel_id"]));
          else ou.delete(membre[1]!);
          return { status: 200, body: {} };
        }
        if (m === "POST" && c === `/guilds/${SERVEUR}/channels`) return { status: 201, body: { id: numero(++base) } };
        if (m === "GET" && c === "/gateway/bot") return { status: 200, body: { session_start_limit: { remaining: 900 } } };
        return undefined;
      },
    });
    b.deps.heures = async () => [21, 21, 21, 21, 21, 21, 21];
    if (o.images) b.deps.paysage = async (nom) => lirePaysage(new Uint8Array(readFileSync(new URL(`../../public/salons/${nom}.bin`, import.meta.url))));
    return b;
  };
  type Monde = ReturnType<typeof monde>;
  interface Reponse {
    type: number;
    data?: { content?: string; custom_id?: string; components?: Loose[] };
  }
  const cliquer = async (b: Monde, joueur: string, id: string, o: Parameters<typeof clic>[2] = {}): Promise<Reponse & { lu: string }> => {
    const noms: Record<string, string> = { [JOD]: "Jod", [ZOE]: "Zoé", [MAX]: "Max", [LEA]: "Léa" };
    const avant = b.reponses.length;
    const r = (await (await vocalInteraction(lireLeClic(clic(joueur, id, { nom: noms[joueur] ?? "Jod", salon: CREER, ...o }))!, b.maintenant(), b.deps)).json()) as Reponse;
    await b.fini();
    return { ...r, lu: r.data?.content ?? JSON.stringify(b.reponses.slice(avant).map((x) => x.body)) };
  };
  /** Ouvre le vocal d'un joueur, avec ces réglages, et rend son salon. */
  const ouvrir = async (b: Monde, joueur = JOD, champs: { nom?: string; places?: string } = {}): Promise<string> => {
    await cliquer(b, joueur, "vocal:m-creer", { champs: { nom: champs.nom ?? "", places: [champs.places ?? "0"] } });
    return sql<string>("select salon as r from internal.vocaux_crees where proprietaire = $1 and ferme_le is null", [joueur]);
  };
  const vocal = (salon: string) => sql<Loose>("select to_jsonb(v) as r from internal.vocaux_crees v where salon = $1", [salon]);
  /** Le dernier réglage des droits envoyé à ce salon : qui peut entrer. */
  const entre = (b: Monde, salon: string, joueur: string, droit = CONNECT): boolean => {
    const r = b.appels.filter((a) => (a.methode === "PATCH" && a.chemin === `/channels/${salon}`) || a.chemin.endsWith("/channels")).findLast((a) => a.body["permission_overwrites"])!;
    return (channelPermissions(SERVEUR, ROLES, [MEMBRE], joueur, parseOverwrites(r.body["permission_overwrites"])) & droit) !== 0n;
  };
  const releve = (presents: Record<string, string[]>, salons: string[]): Record<string, unknown> => ({
    channels: salons.map((id) => ({ id })),
    members: [],
    voice_states: Object.entries(presents).flatMap(([salon, l]) => l.map((id) => ({ user_id: id, channel_id: salon }))),
  });
  const vieillir = (minutes: number) => db.query("update internal.vocaux_crees set cree_le = cree_le - make_interval(mins => $1) where true", [minutes]);

  beforeAll(async () => {
    db = await baseDeTest();
  }, 60_000);
  beforeEach(async () => {
    ou = new Map();
    portes = new Map();
    refus = () => undefined;
    base = 1000;
    oublierLHeure();
    await db.exec(`
      delete from internal.vocaux_crees where true; delete from internal.vocaux_reglages where true; delete from internal.vocaux_cherche where true; delete from internal.vocaux_ouvertures where true;
      delete from internal.salons_lieux where true; delete from internal.salons_panneaux where true; update internal.vocaux_tableau set signature = null where id; update internal.vocaux set pris_le = null where id;
      delete from internal.stateres_victoires where true; delete from internal.sentier_parties where true;
      insert into internal.salons_lieux (cle, salon) values ('creer', '${CREER}'), ('general', '${GENERAL}'), ('rapport', '${RAPPORT}'), ('vocaux', '${CATEGORIE}');
    `);
  });

  it("la première fois une fenêtre, ensuite un clic suffit, avec les mêmes réglages", async () => {
    const b = monde();
    const fenetre = await cliquer(b, JOD, "vocal:creer");
    expect(fenetre).toMatchObject({ type: 9, data: { custom_id: "vocal:m-creer" } });
    expect(JSON.stringify(fenetre.data)).toContain("Vocal de Jod");
    const r = await cliquer(b, JOD, "vocal:m-creer", { champs: { nom: "  Team du soir ", places: ["4"] } });
    const salon = await sql<string>("select salon as r from internal.vocaux_crees");
    expect(r.type).toBe(5);
    expect(r.lu).toContain(`<#${salon}> est ouvert`);
    expect(r.lu).toContain(`https://discord.com/channels/${SERVEUR}/${salon}`);
    const cree = b.appels.find((a) => a.methode === "POST" && a.chemin.endsWith("/channels"))!;
    expect(cree.body).toMatchObject({ name: "Team du soir", type: 2, parent_id: CATEGORIE, user_limit: 4 });
    // Le panneau est dans le chat du vocal, et porte le numéro de son propriétaire.
    const panneau = b.appels.find((a) => a.chemin === `/channels/${salon}/messages`)!;
    for (const geste of ["ouvert", "demande", "ferme", "nom", "couper", "inviter", "exclure", "appeler"]) expect(JSON.stringify(panneau.body)).toContain(`"vocal:${geste}:${JOD}"`);
    expect((await vocal(salon))["message"]).toMatch(/^[0-9]{17,20}$/);

    // Un second vocal : non, il en a déjà un.
    expect((await cliquer(b, JOD, "vocal:creer")).lu).toContain(`Tu as déjà un vocal : <#${salon}>.`);
    await db.query("select public.vocal_fermer($1)", [salon]);
    const encore = await cliquer(b, JOD, "vocal:creer");
    expect(encore.type).toBe(5);
    expect(b.appels.filter((a) => a.methode === "POST" && a.chemin.endsWith("/channels")).at(-1)!.body).toMatchObject({ name: "Team du soir", user_limit: 4 });
  });

  it("sans nom, il porte le pseudo ; déjà en vocal, le robot l'y emmène et écrit la ligne sous le nom", async () => {
    const b = monde();
    ou.set(JOD, AUTRE);
    const salon = await ouvrir(b);
    expect((await vocal(salon))["nom"]).toBe("Vocal de Jod");
    expect(ou.get(JOD)).toBe(salon);
    expect(b.appels.find((a) => a.chemin.endsWith("/voice-status"))?.body).toEqual({ status: "🔊 Ouvert à tous" });
    expect(b.derniere()).toContain(`Tu es dans <#${salon}>.`);
  });

  it("deux clics ensemble n'ouvrent qu'un vocal ; un refus de Discord ne bloque pas le suivant", async () => {
    const b = monde();
    const champs = { nom: "", places: ["0"] };
    await Promise.all([cliquer(b, JOD, "vocal:m-creer", { champs }), cliquer(b, JOD, "vocal:m-creer", { champs })]);
    expect(await sql("select count(*)::int as r from internal.vocaux_crees")).toBe(1);
    expect(b.appels.filter((a) => a.methode === "POST" && a.chemin.endsWith("/channels"))).toHaveLength(1);

    refus = (m, c) => (m === "POST" && c.endsWith("/channels") ? 403 : undefined);
    expect((await cliquer(b, ZOE, "vocal:m-creer", { champs })).lu).toContain(T.sansDroit);
    refus = () => undefined;
    expect(await ouvrir(b, ZOE)).toMatch(/^[0-9]+$/);
  });

  it("sans la catégorie notée par /ranger, rien ne s'ouvre, et le joueur le lit", async () => {
    await db.exec("delete from internal.salons_lieux where cle = 'vocaux'");
    const b = monde();
    expect((await cliquer(b, JOD, "vocal:m-creer", { champs: { nom: "", places: ["0"] } })).lu).toContain(T.sansLieu);
    expect(b.appels.filter((a) => a.methode === "POST")).toEqual([]);
  });

  it("seul son propriétaire le règle, ou qui gère les salons", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    for (const geste of ["ouvert", "demande", "ferme", "m-ferme", "nom", "m-nom", "couper", "m-couper", "inviter", "m-inviter", "exclure", "m-exclure", "appeler", "chercheurs", `oui`, `non`])
      expect((await cliquer(b, ZOE, `vocal:${geste}:${JOD}${geste === "oui" || geste === "non" ? `:${ZOE}` : ""}`, { salon })).lu, geste).toBe(`Seul <@${JOD}> règle ce vocal.`);
    expect((await vocal(salon))["acces"]).toBe(0);
    await cliquer(b, MAX, `vocal:demande:${JOD}`, { salon, droits: GERER });
    expect((await vocal(salon))["acces"]).toBe(1);
  });

  it("sur demande : la demande arrive dans le vocal, accepter laisse entrer, refuser fait attendre", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    const apres = await cliquer(b, JOD, `vocal:demande:${JOD}`, { salon });
    expect(apres.type).toBe(6);
    expect([JOD, ZOE].map((j) => entre(b, salon, j))).toEqual([true, false]);

    expect((await cliquer(b, ZOE, "vocal:rejoindre")).lu).toContain(`vocal:demander:${salon}`);
    expect((await cliquer(b, ZOE, `vocal:demander:${salon}`)).lu).toContain(T.demandePartie("Jod"));
    const demande = b.appels.filter((a) => a.chemin === `/channels/${salon}/messages`).at(-1)!;
    expect(demande.body["allowed_mentions"]).toMatchObject({ users: [JOD] });
    expect(JSON.stringify(demande.body)).toContain(`<@${JOD}> **Zoé** demande à entrer.`);
    // Une seule demande à la fois.
    expect((await cliquer(b, ZOE, `vocal:demander:${salon}`)).lu).toContain(T.demandeDeja("Jod"));

    await cliquer(b, JOD, `vocal:oui:${JOD}:${ZOE}`, { salon, message: numero(77) });
    expect(entre(b, salon, ZOE)).toBe(true);
    expect(b.appels.some((a) => a.methode === "DELETE" && a.chemin === `/channels/${salon}/messages/${numero(77)}`)).toBe(true);
    expect(b.appels.at(-1)!.body["allowed_mentions"]).toMatchObject({ users: [ZOE] });
    expect((await cliquer(b, ZOE, `vocal:demander:${salon}`)).lu).toContain(`Tu peux entrer dans <#${salon}>.`);

    await cliquer(b, MAX, `vocal:demander:${salon}`);
    expect((await cliquer(b, JOD, `vocal:non:${JOD}:${MAX}`, { salon, message: numero(78) })).lu).toContain("n'entrera pas");
    expect(entre(b, salon, MAX)).toBe(false);
    expect((await cliquer(b, MAX, `vocal:demander:${salon}`)).lu).toContain(T.demandeRefusee);
    // Rouvert : plus personne n'a besoin de demander.
    await cliquer(b, JOD, `vocal:ouvert:${JOD}`, { salon });
    expect(entre(b, salon, LEA)).toBe(true);
  });

  it("avec un code : sans accent ni majuscule, cinq essais faux au plus, et le code ne sort jamais", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    await cliquer(b, JOD, `vocal:m-ferme:${JOD}`, { salon, champs: { code: "Gaulé" } });
    expect(await vocal(salon)).toMatchObject({ acces: 2, code: "Gaulé" });
    expect(await cliquer(b, ZOE, `vocal:code:${salon}`)).toMatchObject({ type: 9, data: { custom_id: `vocal:m-code:${salon}` } });
    const essai = (joueur: string, code: string) => cliquer(b, joueur, `vocal:m-code:${salon}`, { champs: { code } });
    expect((await essai(ZOE, "rome")).lu).toContain(T.mauvaisCode);
    expect(entre(b, salon, ZOE)).toBe(false);
    expect((await essai(ZOE, " GAULE ")).lu).toContain(T.bonCode(salon));
    expect(entre(b, salon, ZOE)).toBe(true);
    for (let i = 0; i < 5; i++) await essai(MAX, `faux${i}`);
    expect((await essai(MAX, "gaule")).lu).toContain(T.tropDeCodes);
    expect(entre(b, salon, MAX)).toBe(false);
    // Le code n'est écrit nulle part, sauf dans la fenêtre de son propriétaire.
    expect(JSON.stringify([b.appels, b.reponses, b.journal])).not.toMatch(/gaul[eé]"/i);
    expect(JSON.stringify((await cliquer(b, JOD, `vocal:ferme:${JOD}`, { salon })).data)).toContain("Gaulé");
    expect(JSON.stringify((await cliquer(b, MAX, `vocal:ferme:${JOD}`, { salon, droits: GERER })).data)).not.toContain("Gaulé");
    // Sans code écrit, rien ne se ferme.
    expect((await cliquer(b, JOD, `vocal:m-ferme:${JOD}`, { salon, champs: { code: "  " } })).lu).toContain("Écris un code");
  });

  it("nom et places : les places même si Discord freine le nom, et c'est retenu pour la prochaine fois", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    await cliquer(b, JOD, `vocal:m-nom:${JOD}`, { salon, champs: { nom: "Chill", places: ["3"] } });
    expect(await vocal(salon)).toMatchObject({ nom: "Chill", places: 3 });
    expect(await sql("select to_jsonb(r) - 'le' - 'appele_le' as r from internal.vocaux_reglages r")).toEqual({ joueur: JOD, nom: "Chill", places: 3 });
    refus = (m, c) => (m === "PATCH" && c === `/channels/${salon}` && "name" in (b.appels.at(-1)?.body ?? {}) ? 429 : undefined);
    expect((await cliquer(b, JOD, `vocal:m-nom:${JOD}`, { salon, champs: { nom: "Autre", places: ["5"] } })).lu).toContain(T.nomTropVite);
    expect(await vocal(salon)).toMatchObject({ nom: "Chill", places: 5 });
    refus = () => undefined;
    const fenetre = JSON.stringify((await cliquer(b, JOD, `vocal:nom:${JOD}`, { salon })).data);
    expect(fenetre).toContain('"value":"Chill"');
    expect(fenetre).toContain('{"label":"5","value":"5","default":true}');
  });

  it("couper : un joueur, tout le monde, puis rendre ; ceux qui sont là sont remis dans le vocal pour que ça prenne", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    ou.set(ZOE, salon).set(MAX, AUTRE);
    await db.query("select public.vocaux_presents($1, $2)", [JSON.stringify({ [salon]: [JOD, ZOE] }), [salon]]);
    await cliquer(b, JOD, `vocal:m-couper:${JOD}`, { salon, champs: { micro: [ZOE, MAX], video: [], sons: [], tous: [] } });
    expect([ZOE, MAX, LEA].map((j) => entre(b, salon, j, PARLER))).toEqual([false, false, true]);
    // Max est dans un autre vocal : il y reste.
    expect(b.appels.filter((a) => a.methode === "PATCH" && a.chemin.includes("/members/")).map((a) => [a.chemin.split("/").at(-1), a.body["channel_id"]])).toEqual([[ZOE, salon]]);
    const fenetre = JSON.stringify((await cliquer(b, JOD, `vocal:couper:${JOD}`, { salon })).data);
    expect(fenetre).toContain(`{"id":"${ZOE}","type":"user"}`);
    await cliquer(b, JOD, `vocal:m-couper:${JOD}`, { salon, champs: { micro: [], video: [], sons: [], tous: ["0"] } });
    expect([ZOE, LEA, JOD].map((j) => entre(b, salon, j, PARLER))).toEqual([false, false, true]);
    await cliquer(b, JOD, `vocal:m-couper:${JOD}`, { salon, champs: { micro: [], video: [], sons: [], tous: [] } });
    expect([ZOE, LEA].map((j) => entre(b, salon, j, PARLER))).toEqual([true, true]);
  });

  it("inviter mentionne, exclure fait sortir ceux qui sont là et reprend l'invitation", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    await cliquer(b, JOD, `vocal:demande:${JOD}`, { salon });
    await cliquer(b, JOD, `vocal:m-inviter:${JOD}`, { salon, champs: { joueurs: [ZOE, MAX] } });
    expect([ZOE, MAX, LEA].map((j) => entre(b, salon, j))).toEqual([true, true, false]);
    const mot = b.appels.filter((a) => a.chemin === `/channels/${salon}/messages`).at(-1)!;
    expect(JSON.stringify(mot.body)).toContain(`<@${ZOE}> <@${MAX}> vous êtes invités.`);
    expect(mot.body["allowed_mentions"]).toMatchObject({ users: [ZOE, MAX] });

    ou.set(ZOE, salon).set(MAX, AUTRE).set(JOD, salon);
    const r = await cliquer(b, JOD, `vocal:m-exclure:${JOD}`, { salon, champs: { joueurs: [ZOE, MAX, JOD] } });
    expect(r.lu).toContain(`<@${ZOE}> est sorti.`);
    expect([ou.has(ZOE), ou.get(MAX), ou.get(JOD)]).toEqual([false, AUTRE, salon]);
    expect([ZOE, MAX, JOD].map((j) => entre(b, salon, j))).toEqual([false, false, true]);
    expect((await cliquer(b, JOD, `vocal:m-exclure:${JOD}`, { salon, champs: { joueurs: [LEA] } })).lu).toContain(T.personne);
  });

  it("qui n'a pas le droit de parler n'ouvre pas de vocal, n'entre ni par code ni sur demande, et ne s'invite pas", async () => {
    const b = monde();
    expect((await cliquer(b, ZOE, "vocal:m-creer", { roles: [MUET], champs: { nom: "", places: ["0"] } })).lu).toContain(T.sansParole);
    expect(await sql("select count(*)::int as r from internal.vocaux_crees")).toBe(0);
    const salon = await ouvrir(b);
    await cliquer(b, JOD, `vocal:m-ferme:${JOD}`, { salon, champs: { code: "GAULE" } });
    expect((await cliquer(b, ZOE, `vocal:m-code:${salon}`, { roles: [MUET], champs: { code: "GAULE" } })).lu).toContain(T.sansParole);
    await cliquer(b, JOD, `vocal:demande:${JOD}`, { salon });
    expect((await cliquer(b, ZOE, `vocal:demander:${salon}`, { roles: [MUET] })).lu).toContain(T.sansParole);
    portes.set(ZOE, [MUET]);
    const r = await cliquer(b, JOD, `vocal:m-inviter:${JOD}`, { salon, champs: { joueurs: [ZOE, MAX] } });
    expect(r.lu).toContain(T.pasInvites(`<@${ZOE}>`));
    expect((await vocal(salon)).invites).toEqual([MAX]);
    // Acceptée après coup : le rôle compte encore.
    await cliquer(b, JOD, `vocal:oui:${JOD}:${ZOE}`, { salon });
    expect((await vocal(salon)).invites).toEqual([MAX]);
    // Une seconde invitation ne mentionne personne une seconde fois.
    const avant = b.appels.filter((a) => a.methode === "POST" && a.chemin === `/channels/${salon}/messages`).length;
    await cliquer(b, JOD, `vocal:m-inviter:${JOD}`, { salon, champs: { joueurs: [MAX] } });
    expect(b.appels.filter((a) => a.methode === "POST" && a.chemin === `/channels/${salon}/messages`)).toHaveLength(avant);
  });

  it("le staff ne se coupe pas et ne s'exclut pas, sauf par qui gère les salons", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    portes.set(ZOE, [MODERATEUR]).set(MAX, [STAFF]);
    ou.set(ZOE, salon).set(MAX, salon).set(LEA, salon);
    const coupe = await cliquer(b, JOD, `vocal:m-couper:${JOD}`, { salon, champs: { micro: [ZOE, MAX, LEA], video: [], sons: [], tous: [] } });
    expect(coupe.lu).toContain(T.staff(`<@${ZOE}>, <@${MAX}>`));
    expect((await vocal(salon)).coupes).toEqual({ [LEA]: [0] });
    const sortie = await cliquer(b, JOD, `vocal:m-exclure:${JOD}`, { salon, champs: { joueurs: [ZOE, MAX, LEA] } });
    expect(sortie.lu).toContain(`<@${LEA}> est sorti.`);
    expect([ou.has(ZOE), ou.has(MAX), ou.has(LEA)]).toEqual([true, true, false]);
    await cliquer(b, MAX, `vocal:m-exclure:${JOD}`, { salon, droits: GERER, champs: { joueurs: [ZOE] } });
    expect(ou.has(ZOE)).toBe(false);
  });

  it("une coupure que Discord refuse se dit, et le panneau d'un autre vocal ne sert à rien", async () => {
    const b = monde();
    const [salon, autre] = [await ouvrir(b), await ouvrir(b, MAX)];
    ou.set(ZOE, salon);
    refus = (m, c) => (m === "PATCH" && c.endsWith(`/members/${ZOE}`) ? 429 : undefined);
    expect((await cliquer(b, JOD, `vocal:m-couper:${JOD}`, { salon, champs: { micro: [ZOE], video: [], sons: [], tous: [] } })).lu).toContain(T.plusTard(`<@${ZOE}>`));
    refus = () => undefined;
    await cliquer(b, MAX, `vocal:m-ferme:${MAX}`, { salon: autre, champs: { code: "SECRET" } });
    expect(JSON.stringify((await cliquer(b, JOD, `vocal:ferme:${JOD}`, { salon: autre })).data)).not.toContain("SECRET");
    expect((await cliquer(b, JOD, `vocal:ouvert:${JOD}`, { salon: autre })).lu).toContain(T.ancien);
    expect((await vocal(autre)).acces).toBe(2);
  });

  it("appeler le clan : dans général, avec le rôle ; refusé s'il est fermé, ou trop tôt après le dernier appel", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    await cliquer(b, JOD, `vocal:demande:${JOD}`, { salon });
    expect((await cliquer(b, JOD, `vocal:appeler:${JOD}`, { salon })).lu).toContain(T.ferme);
    await cliquer(b, JOD, `vocal:ouvert:${JOD}`, { salon });
    expect((await cliquer(b, JOD, `vocal:appeler:${JOD}`, { salon })).lu).toContain(`C'est envoyé dans <#${GENERAL}>.`);
    const appels = b.appels.filter((a) => a.chemin === `/channels/${GENERAL}/messages`);
    expect(appels).toHaveLength(1);
    expect(appels[0]!.body["allowed_mentions"]).toMatchObject({ roles: ["1353811132766224414"], users: [] });
    expect(JSON.stringify(appels[0]!.body)).toContain(`Rejoignez <@${JOD}> en <#${salon}> !`);
    expect((await cliquer(b, JOD, `vocal:appeler:${JOD}`, { salon })).lu).toContain(T.attends);
    expect(b.appels.filter((a) => a.chemin === `/channels/${GENERAL}/messages`)).toHaveLength(1);
  });

  it("je cherche une team : une heure, puis l'invitation l'enlève de la liste", async () => {
    const b = monde();
    const salon = await ouvrir(b);
    expect((await cliquer(b, ZOE, "vocal:cherche")).lu).toContain(T.cherche);
    await cliquer(b, MAX, "vocal:cherche");
    const fenetre = JSON.stringify((await cliquer(b, JOD, `vocal:chercheurs:${JOD}`, { salon })).data);
    expect(fenetre).toContain(`{"label":"Zoé","value":"${ZOE}"}`);
    await cliquer(b, JOD, `vocal:m-inviter:${JOD}`, { salon, champs: { joueurs: [ZOE] } });
    expect((await cliquer(b, MAX, "vocal:necherche")).lu).toContain(T.plusCherche);
    expect(await sql("select count(*)::int as r from internal.vocaux_cherche")).toBe(0);
    await cliquer(b, LEA, "vocal:cherche");
    await db.exec("update internal.vocaux_cherche set depuis = now() - interval '61 minutes' where true");
    expect((await cliquer(b, JOD, `vocal:chercheurs:${JOD}`, { salon })).lu).toContain("Plus personne");
  });

  it("un vocal quitté s'efface au premier relevé ; un vocal où personne n'est entré, après deux minutes ; jamais si le relevé manque", async () => {
    const b = monde();
    const [salon, autre] = [await ouvrir(b), await ouvrir(b, ZOE)];
    const efface = (s: string): boolean => b.appels.some((a) => a.methode === "DELETE" && a.chemin === `/channels/${s}`);
    const passer = (presents: Record<string, string[]>) => soignerLesVocaux(releve(presents, [salon, autre, GENERAL]), b.deps);
    for (let i = 0; i < 3; i++) await passer({ [autre]: [ZOE] });
    expect(efface(salon)).toBe(false);
    await vieillir(1);
    await passer({ [autre]: [ZOE] });
    expect(efface(salon)).toBe(false);
    await soignerLesVocaux({ channels: [], voice_states: [], members: [] }, b.deps);
    expect(efface(salon)).toBe(false);
    await vieillir(2);
    await passer({ [autre]: [ZOE] });
    expect([efface(salon), efface(autre)]).toEqual([true, false]);
    expect((await vocal(salon))["ferme_le"]).not.toBeNull();
    // Effacé à la main : la base l'oublie, sans rien redemander à Discord.
    await soignerLesVocaux(releve({}, [GENERAL]), b.deps);
    expect((await vocal(autre))["ferme_le"]).not.toBeNull();
    expect(efface(autre)).toBe(false);
  });

  it("je crée mon vocal puis je le quitte : il part au relevé suivant, sauf si j'y suis revenu ou si Discord ne répond pas", async () => {
    ou.set(JOD, AUTRE).set(LEA, AUTRE);
    const b = monde();
    const efface = (s: string): boolean => b.appels.some((a) => a.methode === "DELETE" && a.chemin === `/channels/${s}`);
    const vide = (s: string) => soignerLesVocaux(releve({}, [s, GENERAL]), b.deps);
    // Le robot m'y a emmené, je sors avant le premier relevé.
    const salon = await ouvrir(b);
    expect(ou.get(JOD)).toBe(salon);
    ou.set(JOD, AUTRE);
    await vide(salon);
    expect(efface(salon)).toBe(true);
    // Le relevé date d'avant son arrivée, puis Discord ne répond pas : il reste.
    const sien = await ouvrir(b, LEA);
    await vide(sien);
    await vieillir(2);
    await vide(sien);
    refus = (m, c) => (m === "GET" && c.includes("/voice-states/") ? 503 : undefined);
    await vide(sien);
    expect(efface(sien)).toBe(false);
    refus = () => undefined;
    ou.delete(LEA);
    await vide(sien);
    expect(efface(sien)).toBe(true);
    // Un ami y est passé, sans le propriétaire : le départ du dernier suffit aussi.
    const second = await ouvrir(b, ZOE);
    await soignerLesVocaux(releve({ [second]: [MAX] }, [second, GENERAL]), b.deps);
    expect(efface(second)).toBe(false);
    // Coupé une seconde pendant le relevé, il est déjà revenu.
    ou.set(MAX, second);
    await vide(second);
    expect(efface(second)).toBe(false);
    await soignerLesVocaux(releve({ [second]: [MAX] }, [second, GENERAL]), b.deps);
    ou.delete(MAX);
    await vide(second);
    expect(efface(second)).toBe(true);
  });

  it("une victoire jouée ensemble se fête une fois dans le vocal, puis la soirée part dans gal-rapport", async () => {
    const uids = [await nouveauMembre(db, { empreinte: "a".repeat(64) }), await nouveauMembre(db, { empreinte: "b".repeat(64) }), await nouveauMembre(db, { empreinte: "c".repeat(64) })];
    const [chef, ami, seul] = (await Promise.all(uids.map((u) => discordDe(db, u)))) as [string, string, string];
    const b = monde();
    const salon = await ouvrir(b, chef, { nom: "Team du soir" });
    await vieillir(90);
    await soignerLesVocaux(releve({ [salon]: [chef, ami] }, [salon]), b.deps);
    await db.exec("update internal.vocaux_presences set premier = now() - interval '80 minutes' where true");
    const partie = async (nom: string, gagnee: boolean, empreintes: string[], minutes: number) => {
      if (gagnee) await db.query("insert into internal.stateres_victoires (partie, debut, points, gaulois, notee_le) values ($1, now() - make_interval(mins => $2 + 20), 2, 2, now() - make_interval(mins => $2))", [nom, minutes]);
      else await db.query("insert into internal.sentier_parties (partie, debut, notee_le) values ($1, now() - make_interval(mins => $2 + 20), now() - make_interval(mins => $2))", [nom, minutes]);
      for (const e of empreintes) await db.query(`insert into internal.${gagnee ? "stateres" : "sentier"}_presences (partie, empreinte) values ($1, $2)`, [nom, e]);
    };
    const [A, B, C] = ["a", "b", "c"].map((x) => x.repeat(64)) as [string, string, string];
    await partie("gagnee1", true, [A, B, C], 2);
    await partie("perdue1", false, [A, B], 30);
    // Un seul du vocal, ou avant que le vocal existe : ne compte pas.
    await partie("solo1", true, [A, C], 3);
    await partie("vieille1", true, [A, B], 200);
    b.appels.length = 0;
    await vocalTic(b.deps);
    await vocalTic(b.deps);
    const fetes = b.appels.filter((a) => a.methode === "POST" && a.chemin === `/channels/${salon}/messages`);
    expect(fetes).toHaveLength(1);
    expect(fetes[0]!.body["allowed_mentions"]).toMatchObject({ users: [] });

    await db.query("select public.vocal_fermer($1)", [salon]);
    await vocalTic(b.deps);
    expect(b.appels.some((a) => a.chemin === `/channels/${RAPPORT}/messages`)).toBe(false);
    await db.exec("update internal.vocaux_crees set ferme_le = now() - interval '16 minutes' where true");
    await vocalTic(b.deps);
    await vocalTic(b.deps);
    const soirees = b.appels.filter((a) => a.chemin === `/channels/${RAPPORT}/messages`);
    expect(soirees).toHaveLength(1);
    expect(JSON.stringify(soirees[0]!.body)).toMatch(/Belle soirée <@[0-9]+> <@[0-9]+>"/);
    expect((soirees[0]!.body["allowed_mentions"] as { users: string[] }).users.sort()).toEqual([chef, ami].sort());
    expect(JSON.stringify(soirees[0]!.body)).not.toContain(seul);
    // Le vocal et ses présents sont oubliés.
    expect(await sql("select count(*)::int as r from internal.vocaux_presences")).toBe(0);
  });

  it("le panneau de créer-ton-vocal ne se redessine que s'il change, et dit l'heure du clan", async () => {
    const b = monde();
    expect(await poserVocaux(CREER, b.deps)).toBe(true);
    const pose = b.appels.find((a) => a.chemin === `/channels/${CREER}/messages`)!;
    expect(JSON.stringify(pose.body)).toContain("Ce soir, le clan joue surtout vers **21 h**.");
    expect(JSON.stringify(pose.body)).toMatch(/"vocal:rejoindre","disabled":true/);
    b.appels.length = 0;
    await vocalTic(b.deps);
    expect(b.appels).toEqual([]);
    await ouvrir(b);
    const refait = b.appels.filter((a) => a.methode === "PATCH" && a.chemin.startsWith(`/channels/${CREER}/messages/`));
    expect(refait).toHaveLength(1);
    expect(JSON.stringify(refait[0]!.body)).not.toMatch(/"vocal:rejoindre","disabled":true/);
  });

  it("plus de six vocaux : la suite en images et la liste en pages, sans dépasser les 40 éléments de Discord", async () => {
    const b = monde({ images: true });
    for (let i = 0; i < 13; i++) await ouvrir(b, numero(100 + i));
    await poserVocaux(CREER, b.deps);
    const elements = (x: unknown): number => (Array.isArray(x) ? x.reduce((n: number, c) => n + elements(c), 0) : x && typeof x === "object" ? 1 + elements((x as Loose)["components"]) + ((x as Loose)["accessory"] ? 1 : 0) : 0);
    const panneau = b.appels.filter((a) => a.chemin === `/channels/${CREER}/messages`).at(-1)!;
    expect(panneau.fichiers).toHaveLength(6);
    expect(JSON.stringify(panneau.body)).toContain('"vocal:suite:1"');
    const suite = await cliquer(b, MAX, "vocal:suite:1");
    expect(suite.type).toBe(5);
    expect(b.reponses.at(-1)!.fichiers).toHaveLength(6);
    expect((await cliquer(b, MAX, "vocal:suite:2:b")).type).toBe(6);
    expect(b.reponses.at(-1)!.fichiers).toHaveLength(1);
    const liste = await cliquer(b, MAX, "vocal:rejoindre");
    expect(liste.lu).toContain("1 sur 2");
    for (const r of [...b.reponses, panneau]) expect(elements(r.body["components"])).toBeLessThanOrEqual(40);
  }, 60_000);

  it("un bouton trop vieux, d'un autre serveur ou inconnu ne fait rien", async () => {
    const b = monde();
    for (const id of ["vocal:", "vocal:rien", "vocal:demander", "vocal:demander:12", `vocal:oui:${JOD}`, `vocal:supprimer:${JOD}`]) expect((await cliquer(b, JOD, id)).lu, id).toBe(T.ancien);
    const c = lireLeClic(clic(JOD, "vocal:creer", { salon: CREER }))!;
    expect(await (await vocalInteraction(c, b.maintenant() - 10, b.deps)).json()).toMatchObject({ data: { content: T.tard } });
    expect(await (await vocalInteraction({ ...c, guilde: null }, b.maintenant(), b.deps)).json()).toMatchObject({ data: { content: T.ancien } });
    expect(b.appels).toEqual([]);
  });

  it("personne n'appelle ces fonctions sans la clé de service", async () => {
    const ouvertes = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where (p.proname like 'vocal\\_%' or p.proname in ('vocaux_etat', 'vocaux_tableau_noter', 'vocaux_chercher', 'vocaux_presents', 'vocaux_feter', 'vocaux_soiree'))
        and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute') or (n.nspname = 'public' and not has_function_privilege('service_role', p.oid, 'execute')))`);
    expect(ouvertes.rows).toEqual([]);
  });
});
