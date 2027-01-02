import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { READY_REASONS } from "../../src/lib/compte/requests";
import { lirePaysage } from "../../supabase/functions/code-discord/atelier/paysage";
import { duree, lesTickets, PANEL_TEXTES, panelInteraction, panelTic, poserPanel, RAISONS } from "../../supabase/functions/code-discord/panel";
import { lireLeClic } from "../../supabase/functions/code-discord/reponses";
import { baseDeTest, commeMembre, discordDe, nouveauMembre } from "./banc-pglite";
import { banc, clic, numero, rpcDe, SERVEUR } from "./robot-banc";

/** Le panel de l'équipe (`code-discord/panel.ts`, migration 20270102000300) : les vraies fonctions du site, un faux Discord. */
type Loose = Record<string, unknown>;
const MAINTENANT = Math.floor(Date.now() / 1000);
/** Un numéro de Discord né à cette heure. */
const neA = (secondes: number, n = 0): string => String(((BigInt(secondes) * 1000n - 1_420_070_400_000n) << 22n) + BigInt(n));
const [CATEGORIE, SALON] = [numero(1), numero(2)];

const ticket = (joueur: string, marque: string, age: number, sujet = "Une question"): Loose => ({ id: neA(MAINTENANT - age, Number(BigInt(joueur) % 1000n)), type: 0, name: `${marque}・question-zoe`, parent_id: numero(9), topic: `Ticket de <@${joueur}> : ${sujet}. Ouvert le <t:${MAINTENANT - age}:f>.` });

let db: PGlite;
let rang = 0;
const une = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;
const membreDe = async (role: string, status = "validated"): Promise<{ uid: string; discord: string }> => {
  const uid = await nouveauMembre(db);
  await db.query("update public.profiles set role = $2::public.site_role, status = $3::public.member_status where user_id = $1", [uid, role, status]);
  return { uid, discord: await discordDe(db, uid) };
};
/** Un joueur qui demande à entrer, par la fonction du site. `pseudo` : il est dans la liste officielle sous ce nom. */
const demande = async (pseudo?: string, lien = `joueur${++rang}`): Promise<{ id: number; uid: string }> => {
  const uid = await nouveauMembre(db, { valide: false });
  await db.query("update public.private_links set discord_name = $2 where user_id = $1", [uid, `zoe_${rang}`]);
  if (pseudo) await db.query("insert into public.clan_roster (public_id_hash, username, game_role) values (internal.hash_public_id($1), $2, 'member')", [lien, pseudo]);
  expect(await commeMembre<Loose>(db, uid, "select public.request_membership_link($1, 'Bonjour à tous') as r", [lien])).toMatchObject({ ok: true });
  return { id: Number(await une("select id::text as r from public.membership_requests where user_id = $1 and status = 'pending'", [uid])), uid };
};
const etatDe = (id: number): Promise<Loose> => une("select to_jsonb(r) as r from public.membership_requests r where id = $1", [id]);

const bancDuPanel = (salons: Loose[] = [], discord?: (methode: string, chemin: string) => { status: number; body?: unknown } | undefined) =>
  banc(rpcDe(db), { maintenant: MAINTENANT, discord: (m, c) => discord?.(m, c) ?? (m === "GET" && c === `/guilds/${SERVEUR}/channels` ? { status: 200, body: salons } : undefined) });
type Banc = ReturnType<typeof bancDuPanel>;
const cliquer = async (b: Banc, joueur: string, id: string, retard = 0): Promise<string> => {
  const r = (await panelInteraction(lireLeClic(clic(joueur, id))!, MAINTENANT - retard, b.deps).json()) as { data?: { content?: string } };
  await b.fini();
  return r.data?.content ?? b.derniere();
};
const boutonsDe = (b: Banc): string[] => [...b.derniere().matchAll(/"custom_id":"([^"]+)"/g)].map((m) => m[1]!);

beforeAll(async () => {
  db = await baseDeTest();
}, 60_000);
beforeEach(async () => {
  await db.exec("delete from public.membership_requests where true; delete from public.clan_roster where true; delete from public.action_limits where true; delete from internal.salons_lieux where true; delete from internal.salons_panneaux where true; update internal.salons_panel set affiche = null, affiche_le = null, nom_le = null where id;");
});

describe("qui peut entrer", () => {
  it("un membre, un compte suspendu, en attente ou inconnu n'ouvre rien et ne décide de rien", async () => {
    const d = await demande("Zoé");
    const refuses = [(await membreDe("member")).discord, (await membreDe("officer", "suspended")).discord, (await membreDe("admin", "pending")).discord, numero(404)];
    for (const joueur of refuses)
      for (const id of ["panel:demande", "panel:ticket", `panel:accepter:${d.id}`, `panel:refuser:${d.id}:0`, `panel:refuser:${d.id}`]) {
        const b = bancDuPanel([ticket(numero(50), "🟠", 60)]);
        const lu = await cliquer(b, joueur, id);
        expect(lu, id).toContain(PANEL_TEXTES.reserve);
        expect(lu).not.toContain("Zoé");
      }
    expect(await etatDe(d.id)).toMatchObject({ status: "pending" });
    expect(await rpcDe(db)("panel_decider", { p_discord: refuses[0], p_id: d.id, p_accepter: true })).toEqual({ ok: false, error: "forbidden" });
  });

  it("un officier, un admin et le fondateur acceptent, comme sur le site, et le journal porte leur nom", async () => {
    for (const role of ["officer", "admin", "founder"]) {
      await db.query("update public.profiles set role = 'admin' where role = 'founder'");
      const [chef, d, parLeSite] = [await membreDe(role), await demande(`Pseudo ${role}`), await demande(`Site ${role}`)];
      const b = bancDuPanel();
      expect(await cliquer(b, chef.discord, `panel:accepter:${d.id}`)).toContain(`**Pseudo ${role}** est accepté.`);
      expect(await commeMembre<Loose>(db, chef.uid, "select public.review_membership($1, true, null) as r", [parLeSite.id])).toEqual({ ok: true });
      const effets = async (x: { id: number; uid: string }): Promise<unknown> => {
        const [r, p, l, j] = [
          await etatDe(x.id),
          await une<Loose>("select jsonb_build_object('status', status, 'valide', validated_at is not null, 'nom', display_name) as r from public.profiles where user_id = $1", [x.uid]),
          await une<Loose>("select jsonb_build_object('lie', openfront_hash is not null, 'pseudo', openfront_username) as r from public.private_links where user_id = $1", [x.uid]),
          await une<Loose[]>("select jsonb_agg(jsonb_build_object('action', action, 'par', actor_id, 'details', details) order by id) as r from public.admin_log where target_id = $1", [x.uid]),
        ];
        return JSON.parse(JSON.stringify([r["status"], r["decided_by"], r["reason"], r["claimed_text"], p, l, j]).replaceAll("Site ", "Pseudo "));
      };
      expect(await effets(d)).toEqual(await effets(parLeSite));
      expect(await effets(d)).toMatchObject(["approved", chef.uid, null, null, { status: "validated", nom: `Pseudo ${role}` }, { lie: true }, [{ action: "membership_approved", par: chef.uid }]]);
    }
    // L'identité posée pour l'appel ne reste pas après lui.
    expect(await une("select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), 'personne') as r")).toBe("personne");
  });

  it("rien de tout cela n'est ouvert au site", async () => {
    const f = ["panel_equipe(text)", "panel_demande(text, bigint)", "panel_decider(text, bigint, boolean, text)", "panel_compter(integer, boolean, integer)", "panel_refaire()"];
    expect(await une("select count(*)::int as r from unnest($1::text[]) f, unnest(array['anon', 'authenticated']) q where has_function_privilege(q, ('public.' || f)::regprocedure, 'execute')", [f])).toBe(0);
    expect(await une("select count(*)::int as r from unnest($1::text[]) f where has_function_privilege('service_role', ('public.' || f)::regprocedure, 'execute')", [f])).toBe(f.length);
  });
});

describe("les demandes", () => {
  it("une à la fois, la plus ancienne d'abord, avec ses deux lignes et rien de caché", async () => {
    const officier = await membreDe("officer");
    const [a, z] = [await demande("Zoé"), await demande()];
    await db.query("update public.membership_requests set created_at = now() - interval '3 hours 5 minutes' where id = $1", [a.id]);
    await db.query("update public.membership_requests set created_at = now() - interval '2 hours 5 minutes' where id = $1", [z.id]);
    const b = bancDuPanel();
    Object.assign(b.deps, { paysage: async (nom: string) => lirePaysage(new Uint8Array(readFileSync(`public/salons/${nom}.bin`))) });
    const un = await cliquer(b, officier.discord, "panel:demande");
    expect(un).toContain("Demande de Zoé. Attend depuis : 3 heures. Liste officielle : présent.");
    expect(b.reponses.at(-1)!.fichiers).toEqual(["gaulois-1.gif"]);
    expect(un).toMatch(/1 sur 2/);
    expect(un).toContain("https://les-gaulois.github.io/direction#demandes");
    expect(boutonsDe(b)).toEqual([`panel:accepter:${a.id}`, `panel:refuser:${a.id}`, "panel:avant", "panel:rang", `panel:demande:${z.id}`]);
    const deux = await cliquer(b, officier.discord, `panel:demande:${z.id}`);
    expect(deux).toMatch(/Demande de zoe_\d+\. Attend depuis : 2 heures\. Liste officielle : absent\./);
    expect(boutonsDe(b).slice(2)).toEqual([`panel:demande:${a.id}`, "panel:rang", "panel:apres"]);
    for (const cache of ["openfront.io", "joueur", "Bonjour", "@exemple.test"]) expect(un + deux, cache).not.toContain(cache);
  });

  it("refuser demande une raison, celle que le joueur lira sur le site", async () => {
    expect(RAISONS.map((r) => r.phrase)).toEqual([...READY_REASONS]);
    const officier = await membreDe("officer");
    const [a, z] = [await demande("Zoé"), await demande("Ana")];
    const b = bancDuPanel();
    const choix = await cliquer(b, officier.discord, `panel:refuser:${a.id}`);
    expect(choix).toContain("Le joueur lira cette raison.");
    expect(boutonsDe(b)).toEqual([0, 1, 2].map((i) => `panel:refuser:${a.id}:${i}`).concat(`panel:demande:${a.id}`));
    expect(await etatDe(a.id)).toMatchObject({ status: "pending" });
    const fait = await cliquer(b, officier.discord, `panel:refuser:${a.id}:1`);
    expect(fait).toContain("**Zoé** est refusé. Le joueur lira : « Pseudo absent de la liste officielle. »");
    expect(boutonsDe(b)).toEqual([`panel:accepter:${z.id}`, `panel:refuser:${z.id}`]);
    expect(await commeMembre<Loose>(db, a.uid, "select public.get_me() as r")).toMatchObject({ status: "pending", request: { status: "refused", reason: READY_REASONS[1] } });
    expect(await une("select details as r from public.admin_log where target_id = $1 and action = 'membership_refused'", [a.uid])).toEqual({ reason: READY_REASONS[1] });
  });

  it("deux décisions ensemble : une seule compte, l'autre le lit", async () => {
    const [un, deux] = [await membreDe("officer"), await membreDe("admin")];
    const d = await demande("Zoé");
    const [b, c] = [bancDuPanel(), bancDuPanel()];
    const [lu, autre] = await Promise.all([cliquer(b, un.discord, `panel:accepter:${d.id}`), cliquer(c, deux.discord, `panel:refuser:${d.id}:0`)]);
    expect([lu, autre].filter((t) => t.includes(PANEL_TEXTES.reglee))).toHaveLength(1);
    expect([lu, autre].filter((t) => /est (accepté|refusé)\./.test(t))).toHaveLength(1);
    expect(await une("select count(*)::int as r from public.admin_log where target_id = $1", [d.uid])).toBe(1);
  });

  it("le même clic deux fois rend la même réponse, sans second journal", async () => {
    const officier = await membreDe("officer");
    const d = await demande("Zoé");
    const b = bancDuPanel();
    for (let i = 0; i < 2; i++) expect(await cliquer(b, officier.discord, `panel:accepter:${d.id}`)).toContain("**Zoé** est accepté.");
    expect(await une("select count(*)::int as r from public.admin_log where target_id = $1", [d.uid])).toBe(1);
  });

  it("une demande disparue entre deux clics le dit, et montre la suivante", async () => {
    const officier = await membreDe("officer");
    const [a, m, z] = [await demande("Ana"), await demande("Milo"), await demande("Zoé")];
    expect(await commeMembre<Loose>(db, m.uid, "select public.cancel_membership_request() as r")).toEqual({ ok: true });
    for (const geste of ["demande", "accepter", "refuser"]) {
      const b = bancDuPanel();
      const lu = await cliquer(b, officier.discord, `panel:${geste}:${m.id}`);
      expect(lu).toContain(PANEL_TEXTES.reglee);
      expect(boutonsDe(b)[0], geste).toBe(`panel:accepter:${z.id}`);
    }
    await db.query("update public.membership_requests set status = 'cancelled' where id = any ($1)", [[a.id, z.id]]);
    const b = bancDuPanel();
    const fin = await cliquer(b, officier.discord, `panel:accepter:${z.id}`);
    expect(fin).toContain(PANEL_TEXTES.reglee);
    expect(fin).toContain(PANEL_TEXTES.vide);
    expect(boutonsDe(b)).toEqual([]);
  });

  it("aucune en attente, un clic trop tardif, un joueur déjà lié, un site muet : rien ne change", async () => {
    const officier = await membreDe("officer");
    const b = bancDuPanel();
    expect(await cliquer(b, officier.discord, "panel:demande")).toContain(PANEL_TEXTES.vide);
    const d = await demande("Zoé", "lien-pris");
    expect(await cliquer(b, officier.discord, `panel:accepter:${d.id}`, 5)).toBe(PANEL_TEXTES.tard);
    await nouveauMembre(db, { empreinte: await une<string>("select internal.hash_public_id('lien-pris') as r") });
    const lie = await cliquer(b, officier.discord, `panel:accepter:${d.id}`);
    expect(lie).toContain(PANEL_TEXTES.liee);
    expect(boutonsDe(b)).toContain(`panel:refuser:${d.id}`);
    b.deps.rpc = async () => null;
    expect(await cliquer(b, officier.discord, `panel:accepter:${d.id}`)).toContain(PANEL_TEXTES.muet);
    expect(boutonsDe(b)).toEqual([`panel:demande:${d.id}`]);
    expect(await etatDe(d.id)).toMatchObject({ status: "pending" });
    expect(await cliquer(b, officier.discord, "panel:constructor")).toBe(PANEL_TEXTES.ancien);
  });

  it("trente actions par minute, comme sur le site", async () => {
    const officier = await membreDe("officer");
    const d = await demande("Zoé");
    await db.query("insert into public.action_limits (user_id, minute, count) values ($1, date_trunc('minute', now()), 30)", [officier.uid]);
    expect(await cliquer(bancDuPanel(), officier.discord, `panel:accepter:${d.id}`)).toContain(PANEL_TEXTES.vite);
    expect(await etatDe(d.id)).toMatchObject({ status: "pending" });
  });
});

describe("les tickets", () => {
  it("se reconnaissent à leur sujet, ceux qui attendent d'abord", () => {
    const [pris, recent, vieux] = [ticket(numero(51), "🟢", 90_000), ticket(numero(52), "🟠", 60), ticket(numero(53), "🟠", 7200, "Signalement d'un tricheur")];
    const lus = lesTickets([{ id: numero(9), type: 4, name: "🎫 Tickets" }, pris, { id: numero(10), type: 0, name: "logs-tickets", topic: null }, recent, { id: numero(11), type: 0, name: "ticket" }, vieux]);
    expect(lus.map((t) => [t.salon, t.sujet, t.pris])).toEqual([[vieux["id"], "Tricheur", false], [recent["id"], "Question", false], [pris["id"], "Question", true]]);
    expect(lus[0]).toMatchObject({ nom: "zoe", ouvert: MAINTENANT - 7200 });
  });

  it("un à la fois, avec son lien ; fermé entre deux clics, il le dit", async () => {
    const officier = await membreDe("officer");
    const [pris, attend] = [ticket(numero(51), "🟢", 600), ticket(numero(52), "🟠", 100_000)];
    const b = bancDuPanel([pris, attend], (m, c) => (m === "GET" && c.endsWith(`/members/${numero(52)}`) ? { status: 200, body: { nick: "Zoé", user: { id: numero(52) } } } : c.includes("/members/") ? { status: 404 } : undefined));
    const un = await cliquer(b, officier.discord, "panel:ticket");
    expect(un).toMatch(/1 sur 2/);
    expect(un).toContain(`https://discord.com/channels/${SERVEUR}/${String(attend["id"])}`);
    const deux = await cliquer(b, officier.discord, `panel:ticket:${String(pris["id"])}`);
    expect(deux).toContain(PANEL_TEXTES.pris);
    expect(deux).toContain(String(pris["id"]));
    expect(await cliquer(b, officier.discord, `panel:ticket:${numero(77)}`)).toContain(PANEL_TEXTES.ferme);
    expect(await cliquer(bancDuPanel(), officier.discord, "panel:ticket")).toContain(PANEL_TEXTES.sansTicket);
    expect(await cliquer(bancDuPanel([], (m) => (m === "GET" ? { status: 500 } : undefined)), officier.discord, "panel:ticket")).toContain(PANEL_TEXTES.discordMuet);
  });
});

describe("le panneau et le nom de la catégorie", () => {
  const poser = async (nom = "🔒 Panel Staff", tickets: Loose[] = [], patch?: () => { status: number } | undefined) => {
    const categorie: Loose = { id: CATEGORIE, type: 4, name: nom };
    await rpcDe(db)("salons_lieux_noter", { p_lieux: { panel: SALON, panel_categorie: CATEGORIE } });
    const b = bancDuPanel([categorie, ...tickets], (m) => (m === "PATCH" ? patch?.() : undefined));
    /** Un passage de la minute : les changements demandés à Discord, le nouveau nom appliqué à la catégorie. */
    const passer = async (): Promise<string[]> => {
      const avant = b.appels.length;
      await panelTic(b.deps);
      return b.appels.slice(avant).filter((a) => a.methode !== "GET").map((a) => {
        if (a.chemin !== `/channels/${CATEGORIE}`) return "panneau";
        if (!patch?.()) categorie["name"] = a.body["name"];
        return String(a.body["name"]);
      });
    };
    return { b, passer, categorie };
  };
  const vieillir = (colonne: "nom_le" | "affiche_le", minutes: number) => db.query(`update internal.salons_panel set ${colonne} = ${colonne} - make_interval(mins => $1) where id`, [minutes]);

  it("disent combien attendent : les demandes, et les tickets que personne n'a pris", async () => {
    await demande("Zoé");
    await demande("Ana");
    const { b } = await poser("🔒 Panel Staff", [ticket(numero(51), "🟠", 60), ticket(numero(52), "🟢", 60)]);
    expect(await poserPanel(SALON, b.deps)).toBe(true);
    const page = JSON.stringify(b.appels.findLast((a) => a.methode === "POST")!.body).replace(/[\u2000-\u200a\u2800]/g, "");
    expect(page).toContain('"Demandes (2)"');
    expect(page).toContain('"Tickets (1)"');
    expect(page).not.toContain("panel:opl");
  });

  it("l'annonce du site s'efface une fois le panneau à jour, une minute après ; rien d'autre ne s'efface", async () => {
    await rpcDe(db)("salons_lieux_noter", { p_lieux: { panel: SALON, panel_categorie: CATEGORIE } });
    await db.exec("delete from internal.staff_instant_notices where true; delete from net._http_response where true");
    const annonce = async (n: number, age: number, salon = SALON, statut = 200, content = "Nouvelle demande d'adhésion sur le site du clan.") => {
      await db.query("insert into internal.staff_instant_notices (net_id, request_id, sent_at) values ($1, 1, now() - make_interval(secs => $2))", [n, age]);
      await db.query("insert into net._http_response (id, status_code, content) values ($1, $2, $3)", [n, statut, statut === 200 ? JSON.stringify({ id: numero(n), channel_id: salon, content }) : null]);
    };
    let statut = 500;
    const b = bancDuPanel([], (m) => (m === "PATCH" ? { status: statut } : undefined));
    await poserPanel(SALON, b.deps);
    b.appels.length = 0;
    const effaces = () => b.appels.filter((a) => a.methode === "DELETE").map((a) => a.chemin);
    await demande("Zoé");
    await annonce(70, 90);
    await annonce(71, 20);
    await annonce(72, 90, numero(3));
    await annonce(73, 90, SALON, 204);
    await annonce(74, 90, SALON, 200, "La sauvegarde est faite.");
    // Le panneau n'a pas pu se mettre à jour, ou a été effacé à la main : l'annonce est la seule à le dire, au passage suivant aussi.
    for (statut of [500, 404]) {
      await panelTic(b.deps);
      await panelTic(b.deps);
      await db.exec("update internal.salons_panel set affiche_le = affiche_le - interval '10 minutes' where id");
    }
    expect(effaces()).toEqual([]);
    statut = 200;
    await panelTic(b.deps);
    await panelTic(b.deps);
    expect(effaces()).toEqual([`/channels/${SALON}/messages/${numero(70)}`]);
  });

  it("le site demande à Discord le numéro de son annonce, et le serveur seul lit la liste", async () => {
    expect(await une("select pg_get_functiondef('internal.announce_request_now()'::regprocedure) as r")).toContain("params := jsonb_build_object('wait', 'true')");
    for (const qui of ["anon", "authenticated"]) expect(await une(`select has_function_privilege('${qui}', 'public.panel_annonces()', 'execute') as r`)).toBe(false);
  });

  it("ne bougent que si un nombre change, et la catégorie change de nom toutes les six minutes au plus", async () => {
    const { b, passer } = await poser();
    await poserPanel(SALON, b.deps);
    const page = JSON.stringify(b.appels.at(-1)!.body);
    expect(page).not.toMatch(/\([0-9]/);
    expect(await passer()).toEqual([]);
    const d = await demande("Zoé");
    expect(await passer()).toEqual(["🔒 Panel Staff (1)", "panneau"]);
    expect(await passer()).toEqual([]);
    await demande("Ana");
    await demande("Milo");
    expect(await passer()).toEqual(["panneau"]);
    await vieillir("nom_le", 5);
    expect(await passer()).toEqual([]);
    await vieillir("nom_le", 1);
    expect(await passer()).toEqual(["🔒 Panel Staff (3)"]);
    await db.query("update public.membership_requests set status = 'cancelled' where status = 'pending'");
    await vieillir("nom_le", 6);
    expect(await passer()).toEqual(["🔒 Panel Staff", "panneau"]);
    expect(await etatDe(d.id)).toMatchObject({ status: "cancelled" });
  });

  it("gardent le nom choisi par l'équipe", async () => {
    await demande("Zoé");
    const { passer } = await poser("Le bureau (du chef) (12)");
    expect(await passer()).toEqual(["Le bureau (du chef) (1)"]);
  });

  it("réessaient plus tard quand Discord refuse, sans insister", async () => {
    await demande("Zoé");
    const { b, passer } = await poser();
    await poserPanel(SALON, b.deps);
    await demande("Ana");
    const refuse = await poser("🔒 Panel Staff", [], () => ({ status: 403 }));
    expect(await refuse.passer()).toEqual(["🔒 Panel Staff (2)", "panneau"]);
    expect(await refuse.passer()).toEqual([]);
    await vieillir("affiche_le", 5);
    expect(await passer()).toEqual(["panneau"]);
  });

  it("se taisent quand Discord ne donne pas ses salons, ou quand rien n'est posé", async () => {
    await demande("Zoé");
    const rien = bancDuPanel();
    await panelTic(rien.deps);
    expect(rien.appels).toEqual([]);
    await rpcDe(db)("salons_lieux_noter", { p_lieux: { panel_categorie: CATEGORIE } });
    const muet = bancDuPanel([], () => ({ status: 503 }));
    await panelTic(muet.deps);
    expect(await poserPanel(SALON, muet.deps)).toBe(false);
    expect(muet.appels.every((a) => a.methode === "GET")).toBe(true);
  });
});

it("une durée se lit en un mot ou deux", () => {
  expect([-5, 59, 60, 3599, 3600, 7200, 86_399, 86_400, 172_800].map(duree)).toEqual(["un instant", "un instant", "1 minute", "59 minutes", "1 heure", "2 heures", "23 heures", "1 jour", "2 jours"]);
});
