import { existsSync, readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { accueilInteraction, accueilTic, arriveesDe, photoDuMembre, PREFIXE } from "../../supabase/functions/code-discord/accueil";
import { lirePaysage } from "../../supabase/functions/code-discord/atelier/paysage";
import { lireTenue, TENUE_DE_DEPART } from "../../supabase/functions/code-discord/gaulois";
import type { Deps } from "../../supabase/functions/code-discord/index";
import { lireLeClic, type Loose } from "../../supabase/functions/code-discord/reponses";
import { baseDeTest, commeMembre, discordDe, nouveauMembre } from "./banc-pglite";
import { banc, clic, numero, rpcDe, SERVEUR, type Rpc } from "./robot-banc";

const [GENERAL, NOUVEAUX, CREER, VOCAL, AUTRE_VOCAL, ABSENTS, TICKETS] = [71, 72, 73, 74, 75, 76, 77].map(numero) as [string, string, string, string, string, string, string];
const FORMULAIRE = `ticket:ouvrir:recrutement:${numero(81)}:${numero(82)}:${numero(83)}`;
const EMPREINTE = "0123456789abcdef0123456789abcdef";

let suite = 0;
/** Un numéro de Discord né il y a `minutes`. */
const ne = (minutes = 0): string => String((BigInt(Date.now() - minutes * 60_000 - 1420070400000) << 22n) + BigInt(++suite));

describe("ce qui se lit chez Discord", () => {
  it("une arrivée est le message de Discord, ou l'image qui l'a remplacé, sous le même numéro", () => {
    const [a, b, c] = [numero(1), numero(2), numero(3)];
    const image = (id: string, joueur: string) => ({ filename: `arrivee-${id}-${joueur}-4-nuit.png` });
    expect(
      arriveesDe([
        { id: a, type: 7, author: { id: b } },
        { id: numero(9), type: 0, author: { id: c, bot: true }, attachments: [image(a, b), image(c, a)] },
        // Un robot qui arrive, un joueur qui imite l'image, un message ordinaire.
        { id: numero(4), type: 7, author: { id: c, bot: true } },
        { id: numero(5), type: 0, author: { id: b }, attachments: [image(numero(6), b)] },
        { id: numero(7), type: 0, author: { id: b }, content: "salut" },
      ]),
    ).toEqual([{ message: a, joueur: b }, { message: c, joueur: a }]);
    expect(arriveesDe(null)).toEqual([]);
  });

  it("la photo du serveur passe avant celle du compte, toujours en PNG", () => {
    const j = numero(1);
    expect(photoDuMembre(SERVEUR, j, { avatar: EMPREINTE, user: { avatar: `a_${EMPREINTE}` } })).toBe(`https://cdn.discordapp.com/guilds/${SERVEUR}/users/${j}/avatars/${EMPREINTE}.png?size=128`);
    expect(photoDuMembre(SERVEUR, j, { user: { avatar: `a_${EMPREINTE}` } })).toBe(`https://cdn.discordapp.com/avatars/${j}/a_${EMPREINTE}.png?size=128`);
    expect(photoDuMembre(SERVEUR, j, { avatar: "../../x", user: { avatar: null } })).toBeNull();
  });
});

describe("la bienvenue et le parrain, avec un faux Discord et un vrai Postgres", () => {
  let db: PGlite;
  let rpc: Rpc;
  /** Les messages de chaque salon, messages privés compris (sous le numéro du joueur). */
  let salons: Map<string, Map<string, string>>;
  let nouveaux: Loose[];
  let membres: Map<string, Loose>;
  /** Où est chaque joueur : un salon, le casque coupé, ou une panne de Discord. */
  let vocal: Map<string, { salon: string; sourd?: boolean } | "panne">;
  let refuse: (chemin: string) => boolean;
  let images: boolean;
  let photos: string[];

  const messages = (salon: string): string[] => [...(salons.get(salon)?.values() ?? [])];
  const b = () => {
    const faux = banc(rpc, {
      discord: (methode, chemin, body) => {
        if (chemin === `/guilds/${SERVEUR}`) return { status: 200, body: { id: SERVEUR, afk_channel_id: ABSENTS } };
        if (chemin.startsWith(`/channels/${NOUVEAUX}/messages`)) return { status: 200, body: nouveaux };
        const joueur = /\/(members|voice-states)\/(\d+)$/.exec(chemin);
        if (joueur?.[1] === "members") return membres.has(joueur[2]!) ? { status: 200, body: membres.get(joueur[2]!)! } : { status: 404, body: { code: 10007 } };
        if (joueur) {
          const v = vocal.get(joueur[2]!);
          if (v === "panne") return { status: 503 };
          return v ? { status: 200, body: { channel_id: v.salon, self_deaf: v.sourd === true } } : { status: 404, body: { code: 10065 } };
        }
        if (chemin === "/users/@me/channels") return { status: 200, body: { id: String(body["recipient_id"]) } };
        const m = /^\/channels\/(\d+)\/messages(?:\/(\d+))?$/.exec(chemin);
        if (!m) return undefined;
        if (refuse(chemin)) return { status: 403 };
        const salon = salons.get(m[1]!) ?? new Map<string, string>();
        salons.set(m[1]!, salon);
        if (methode === "GET") return salon.has(m[2]!) ? { status: 200, body: JSON.parse(salon.get(m[2]!)!) as Loose } : { status: 404 };
        if (methode === "DELETE") return { status: salon.delete(m[2]!) ? 204 : 404 };
        if (methode === "PATCH" && !salon.has(m[2]!)) return { status: 404 };
        const id = m[2] ?? ne();
        salon.set(id, JSON.stringify(body));
        return { status: 200, body: { ...body, id } };
      },
    });
    const paysage = async (nom: string) => {
      const fichier = `public/salons/${nom}.bin`;
      return images && existsSync(fichier) ? lirePaysage(new Uint8Array(readFileSync(fichier))) : null;
    };
    const fichierDiscord = async (url: string) => (photos.push(url), new Uint8Array([1, 2, 3]));
    return { ...faux, deps: { ...faux.deps, paysage, fichierDiscord } as unknown as Deps };
  };

  /** Le temps passe, puis le robot fait son tour de chaque minute. */
  const reculer = async (minutes: number) => {
    const de = `interval '${minutes} minutes'`;
    await db.exec(`update internal.parrain_missions set demande_le = demande_le - ${de}, oui_le = oui_le - ${de}, fin = fin - ${de}, lu_le = lu_le - ${de} where true;
      update internal.parrain_envois set pris_le = pris_le - ${de} where true; update internal.arrivees set pris_le = pris_le - ${de} where true;`);
  };
  const tour = async (minutes = 1) => {
    await reculer(minutes);
    const un = b();
    await accueilTic(un.deps);
    return un;
  };
  const tours = async (n: number) => {
    for (let i = 0; i < n; i++) await tour();
  };
  const cliquer = async (joueur: string, id: string, o: { nom?: string; retard?: number } = {}) => {
    const un = b();
    const r = accueilInteraction(lireLeClic(clic(joueur, id, { nom: o.nom ?? "Jod" }))!, un.deps.nowSeconds() - (o.retard ?? 0), un.deps);
    const tout = JSON.stringify(await r.json());
    await un.fini();
    return { ...un, tout, lu: un.reponses.map((x) => JSON.stringify(x.body)).join("\n") };
  };

  const arriver = (joueur: string, nom: string, minutes = 0): string => {
    const id = ne(minutes);
    nouveaux.unshift({ id, type: 7, author: { id: joueur } });
    membres.set(joueur, { user: { id: joueur, username: nom.toLowerCase(), global_name: nom, avatar: EMPREINTE } });
    return id;
  };
  /** Un membre qui peut être parrain : son compte, son Gaulois, `solde` statères. */
  const membre = async (solde = 2000, o: Parameters<typeof nouveauMembre>[1] = {}) => {
    const uid = await nouveauMembre(db, o);
    if (solde > 0) await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, $3)", [uid, solde, `essai/${uid}`]);
    return { uid, id: await discordDe(db, uid) };
  };
  const solde = async (uid: string) => (await db.query<{ s: number }>("select coalesce((select solde from internal.stateres_soldes where user_id = $1), 0)::int as s", [uid])).rows[0]!.s;
  const lignes = async (uid: string) => (await db.query<{ n: string; m: number }>("select nature as n, montant::int as m from internal.stateres_mouvements where user_id = $1 and nature like '%parrain%' order by id", [uid])).rows.map((l) => `${l.n} ${l.m}`);
  const mission = async () => (await db.query<{ id: number; etat: string; raison: string | null; ensemble: number; attente: number }>("select id::int, etat, raison, ensemble, attente from internal.parrain_missions order by id desc limit 1")).rows[0];

  /** Le nouveau est salué, un membre s'engage. */
  const engage = async (montant = 2000) => {
    const parrain = await membre(montant);
    const nouveau = ne();
    const arrivee = arriver(nouveau, "Boïen");
    await tour();
    await cliquer(parrain.id, `${PREFIXE}engage:${arrivee}:${nouveau}`);
    const { id } = (await mission())!;
    return { parrain, nouveau, arrivee, id, repondre: (oui: boolean, qui = nouveau) => cliquer(qui, `${PREFIXE}${oui ? "oui" : "non"}:${id}:${nouveau}`, { nom: "Boïen" }) };
  };
  const enRoute = async () => {
    const e = await engage();
    await e.repondre(true);
    return e;
  };
  const ensemble = (e: { parrain: { id: string }; nouveau: string }) => {
    vocal.set(e.parrain.id, { salon: VOCAL });
    vocal.set(e.nouveau, { salon: VOCAL });
  };

  beforeAll(async () => {
    db = await baseDeTest();
    rpc = rpcDe(db);
  }, 60_000);
  beforeEach(async () => {
    await db.exec("delete from internal.arrivees where true; delete from internal.arrivees_depart where true; insert into internal.arrivees_depart (depuis) values (now() - interval '1 day'); delete from internal.salons_panneaux where true;");
    await rpc("salons_lieux_noter", { p_lieux: { general: GENERAL, nouveaux: NOUVEAUX, creer: CREER } });
    [salons, nouveaux, membres, vocal, refuse, images, photos] = [new Map(), [], new Map(), new Map(), () => false, false, []];
  });

  describe("la bienvenue", () => {
    it("le premier passage ne pose que le point de départ, puis chaque arrivée est saluée une seule fois", async () => {
      await db.query("delete from internal.arrivees_depart where true");
      arriver(ne(), "Ancien", 5);
      await tour();
      await tour();
      expect(messages(GENERAL)).toEqual([]);

      await db.query("update internal.arrivees_depart set depuis = now() - interval '1 minute' where id");
      const [x, y] = [ne(), ne()];
      const premiere = arriver(x, "Boïen");
      arriver(y, "Abe");
      await tour();
      expect(messages(GENERAL)).toHaveLength(1);
      // L'autre robot remplace le message par son image : c'est la même arrivée.
      nouveaux = nouveaux.filter((m) => m["id"] !== premiere);
      nouveaux.push({ id: ne(), type: 0, author: { id: numero(5), bot: true }, attachments: [{ filename: `arrivee-${premiere}-${x}-2-foret.png` }] });
      await tours(3);
      expect(messages(GENERAL)).toHaveLength(2);
      expect(messages(GENERAL)[0]).toContain(`<@${x}>`);
      expect(messages(GENERAL)[0]).toContain(`"users":["${x}"]`);
      expect(messages(GENERAL)[0]).toContain(`${PREFIXE}je:${premiere}`);
      expect(messages(GENERAL)[1]).toContain(`<@${y}>`);
    });

    it("qui a son compte du site depuis plus d'une semaine revient : salué, sans parrain", async () => {
      const [ancien, recent] = [await membre(), await membre()];
      await db.query("update public.profiles set created_at = now() - interval '8 days' where user_id = $1", [ancien.uid]);
      await db.query("update public.profiles set created_at = now() - interval '1 day' where user_id = $1", [recent.uid]);
      for (const [qui, libre] of [[ancien.id, false], [recent.id, true]] as const)
        expect(await rpc("arrivees_prendre", { p_arrivees: [{ message: ne(), joueur: qui }] })).toMatchObject({ arrivee: { joueur: qui, libre } });
    });

    it("ni les robots, ni les vieux, ni les partis, ni les publicités, ni qui sort et revient", async () => {
      const [robot, parti, pub, x] = [ne(), ne(), ne(), ne()];
      arriver(robot, "Robot");
      membres.set(robot, { user: { id: robot, username: "robot", bot: true } });
      arriver(ne(), "Vieux", 180);
      arriver(parti, "Parti");
      membres.delete(parti);
      arriver(pub, "discord.gg/abc");
      await tours(5);
      expect(messages(GENERAL)).toEqual([]);
      arriver(x, "Boïen", 1);
      await tour();
      arriver(x, "Boïen");
      await tours(2);
      expect(messages(GENERAL)).toHaveLength(1);
    });

    it("deux passages croisés ne saluent qu'une fois, et une panne de Discord recommence plus tard", async () => {
      arriver(ne(), "Boïen");
      refuse = () => true;
      await tour();
      expect(messages(GENERAL)).toEqual([]);
      refuse = () => false;
      await tour();
      expect(messages(GENERAL)).toEqual([]);
      await reculer(3);
      await Promise.all([accueilTic(b().deps), accueilTic(b().deps)]);
      expect(messages(GENERAL)).toHaveLength(1);
    });

    it("« Rejoindre le clan » reprend le bouton du panneau des tickets, sinon mène à la page du site", async () => {
      arriver(ne(), "Boïen");
      await tour();
      expect(messages(GENERAL)[0]).toContain("https://les-gaulois.github.io/rejoindre");
      const panneau = ne();
      salons.set(TICKETS, new Map([[panneau, JSON.stringify({ components: [{ type: 1, components: [{ type: 2, custom_id: FORMULAIRE }] }] })]]));
      await rpc("salons_panneau_noter", { p_cle: "tickets", p_salon: TICKETS, p_message: panneau });
      arriver(ne(), "Abe");
      await tour();
      expect(messages(GENERAL)[1]).toContain(FORMULAIRE);
      expect(messages(GENERAL)[1]).not.toContain("/rejoindre");
    });

    it("quatre Gaulois du clan au plus : des membres validés, au pseudo public, toujours les mêmes pour une arrivée", async () => {
      const inscrire = async (pseudo: string | null, valide = true) => {
        const empreinte = `${++suite}`.padStart(64, "0");
        await db.query("insert into public.clan_roster (public_id_hash, username, game_role) values ($1, $2, 'member')", [empreinte, pseudo]);
        const uid = await nouveauMembre(db, { valide, empreinte });
        await db.query("update internal.gaulois set tenue = $2 where user_id = $1", [uid, JSON.stringify(TENUE_DE_DEPART)]);
      };
      await inscrire(null);
      await inscrire("Attend", false);
      for (const p of ["Abe", "Bri", "Cam", "Dag", "Eno"]) await inscrire(p);
      const lus = async (graine: string) => ((await rpc("accueil_gaulois", { p_graine: graine }))!["gaulois"] as Loose[]).map((g) => (expect(lireTenue(g["tenue"])).not.toBeNull(), String(g["nom"])));
      const un = await lus("1");
      expect(un).toHaveLength(4);
      expect(un.every((nom) => ["Abe", "Bri", "Cam", "Dag", "Eno"].includes(nom))).toBe(true);
      expect(await lus("1")).toEqual(un);
      const tirages = new Set((await Promise.all(["2", "3", "4", "5", "6"].map(lus))).map(String));
      expect(tirages.size).toBeGreaterThan(1);
    });

    it("une photo illisible n'empêche pas l'image", async () => {
      images = true;
      const x = ne();
      arriver(x, "Boïen");
      const un = await tour();
      expect(photos).toEqual([`https://cdn.discordapp.com/avatars/${x}/${EMPREINTE}.png?size=128`]);
      expect(un.appels.find((a) => a.methode === "POST")!.fichiers).toHaveLength(1);
      expect(un.journal).toEqual([]);
    });
  });

  describe("avant le oui", () => {
    it("sans compte ou sans Gaulois : « Lie ton compte » ; un membre pas encore validé peut accueillir", async () => {
      const arrivee = arriver(ne(), "Boïen");
      await tour();
      const sansGaulois = await membre(2000, { gaulois: false });
      for (const qui of [ne(), sansGaulois.id]) {
        const r = await cliquer(qui, `${PREFIXE}je:${arrivee}`);
        expect(r.lu).toContain("crée ton premier Gaulois");
        expect(r.lu).toContain("https://les-gaulois.github.io/compte");
      }
      const r = await cliquer((await membre(2000, { valide: false })).id, `${PREFIXE}je:${arrivee}`);
      expect(r.tout).toContain('"flags":64');
      expect(r.lu).toContain("Tu prends un engagement");
      expect(r.lu).toContain(`${PREFIXE}engage:${arrivee}`);
      expect(await mission()).toBeUndefined();
    });

    it("sans 500 statères : c'est dit, et il ne peut pas s'engager", async () => {
      const nouveau = ne();
      const arrivee = arriver(nouveau, "Boïen");
      await tour();
      const pauvre = await membre(380);
      const r = await cliquer(pauvre.id, `${PREFIXE}je:${arrivee}`);
      expect(r.lu).toContain("Il te manque 120 statères");
      expect(r.lu).toMatch(/"disabled":true[^}]*engage:|engage:[^}]*"disabled":true/);
      // Un vieux bouton n'y change rien.
      expect((await cliquer(pauvre.id, `${PREFIXE}engage:${arrivee}:${nouveau}`)).lu).toContain("Il te manque 120 statères");
      expect(await mission()).toBeUndefined();
    });

    it("s'engager : la bienvenue dit qui l'accueille, le nouveau est mentionné, rien n'est pris", async () => {
      const e = await engage();
      expect(messages(GENERAL)).toHaveLength(2);
      expect(messages(GENERAL)[0]).toContain("Jod l'accueille");
      expect(messages(GENERAL)[1]).toContain(`<@${e.nouveau}> bienvenue ! **Jod** veut t'accueillir`);
      expect(messages(GENERAL)[1]).toContain(`"users":["${e.nouveau}"]`);
      expect(await solde(e.parrain.uid)).toBe(2000);
    });

    it("un seul parrain par nouveau, un seul nouveau par parrain, et jamais soi-même", async () => {
      const e = await engage();
      const second = await membre();
      expect((await cliquer(second.id, `${PREFIXE}je:${e.arrivee}`)).lu).toContain("l'accueille déjà");
      expect((await cliquer(second.id, `${PREFIXE}engage:${e.arrivee}:${e.nouveau}`)).lu).toContain("l'accueille déjà");
      expect((await cliquer(e.parrain.id, `${PREFIXE}engage:${e.arrivee}:${e.nouveau}`)).lu).toContain("C'est déjà toi");
      const autre = ne();
      const suivante = arriver(autre, "Abe");
      await tour();
      expect((await cliquer(e.parrain.id, `${PREFIXE}engage:${suivante}:${autre}`)).lu).toContain("un seul nouveau à la fois");
      const lui = arriver(second.id, "Zoe");
      await tour();
      expect((await cliquer(second.id, `${PREFIXE}je:${lui}`)).lu).toContain("C'est toi, le nouveau");
    });

    it("deux membres s'engagent ensemble : un seul passe", async () => {
      const nouveau = ne();
      const arrivee = arriver(nouveau, "Boïen");
      await tour();
      const [un, deux] = [await membre(), await membre()];
      const r = await Promise.all([un, deux].map((m) => rpc("parrain_engager", { p_discord: m.id, p_nom: "Jod", p_arrivee: arrivee })));
      expect(r.map((x) => x?.["ok"]).sort()).toEqual([false, true]);
      expect(r.find((x) => x?.["ok"] === false)?.["error"]).toBe("deja_pris");
    });

    it("annuler, un clic trop vieux, un nouveau déjà parti : rien ne s'engage", async () => {
      const nouveau = ne();
      const arrivee = arriver(nouveau, "Boïen");
      await tour();
      const m = await membre();
      expect((await cliquer(m.id, `${PREFIXE}annule`)).lu).toContain("Rien n'est engagé");
      expect((await cliquer(m.id, `${PREFIXE}engage:${arrivee}:${nouveau}`, { retard: 10 })).reponses).toEqual([]);
      membres.delete(nouveau);
      expect((await cliquer(m.id, `${PREFIXE}engage:${arrivee}:${nouveau}`)).lu).toContain("n'est plus sur le serveur");
      expect((await cliquer(m.id, `${PREFIXE}autre`)).tout).toContain("ne sert plus");
      expect(await mission()).toBeUndefined();
    });

    it("« Non merci » : rien n'est perdu, et personne ne le lui redemande", async () => {
      const e = await engage();
      expect((await e.repondre(true, e.parrain.id)).tout).toContain("peut répondre");
      expect((await mission())!.etat).toBe("demande");
      await e.repondre(false);
      await tour();
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "refus" });
      expect(messages(e.parrain.id).join()).toContain("Boïen préfère découvrir seul. **Tu ne perds rien.**");
      expect(messages(GENERAL)).toHaveLength(1);
      expect(messages(GENERAL)[0]).not.toContain("accueille");
      expect((await cliquer((await membre()).id, `${PREFIXE}je:${e.arrivee}`)).lu).toContain("terminé");
      expect(await lignes(e.parrain.uid)).toEqual([]);
    });

    it("30 minutes sans réponse : tout s'annule, et un autre membre peut l'accueillir", async () => {
      const e = await engage();
      await tour(28);
      expect((await mission())!.etat).toBe("demande");
      await tour(3);
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "sans_reponse" });
      expect(messages(e.parrain.id).join()).toContain("n'a pas répondu en 30 minutes");
      expect(messages(GENERAL)).toHaveLength(1);
      expect(messages(GENERAL)[0]).toContain(`${PREFIXE}je:${e.arrivee}`);
      expect((await e.repondre(true)).lu).toContain("trop tard");
      expect(await solde(e.parrain.uid)).toBe(2000);
      const second = await membre();
      await cliquer(second.id, `${PREFIXE}engage:${e.arrivee}:${e.nouveau}`, { nom: "Zoe" });
      expect(await mission()).toMatchObject({ etat: "demande" });
      expect(messages(GENERAL)[0]).toContain("Zoe l'accueille");
    });

    it("Discord refuse la question : le parrain n'attend pas pour rien", async () => {
      const nouveau = ne();
      const arrivee = arriver(nouveau, "Boïen");
      await tour();
      const m = await membre();
      refuse = (chemin) => chemin === `/channels/${GENERAL}/messages`;
      await cliquer(m.id, `${PREFIXE}engage:${arrivee}:${nouveau}`);
      await tours(7);
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "envoi" });
      expect(messages(m.id).join()).toContain("**Tu ne perds rien.**");
    });

    it("plus assez de statères au oui : annulé, dit aux deux, jamais de solde négatif", async () => {
      const e = await engage(600);
      await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'achat', -300, 'essai/achat')", [e.parrain.uid]);
      await e.repondre(true);
      await tour();
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "solde" });
      expect(messages(GENERAL).join()).toContain(`<@${e.nouveau}> **Jod** ne peut plus t'accueillir`);
      expect(messages(e.parrain.id).join()).toContain("tu ne peux plus mettre 500 statères de côté");
      expect([await solde(e.parrain.uid), await lignes(e.parrain.uid)]).toEqual([300, []]);
    });

    it("le mode GOD ne joue pas, et rien n'est pris s'il démarre avant le oui", async () => {
      const e = await engage();
      await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, '{}'::jsonb)", [e.parrain.uid]);
      await e.repondre(true);
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "solde" });
      const autre = ne();
      const arrivee = arriver(autre, "Abe");
      await tour();
      expect((await cliquer(e.parrain.id, `${PREFIXE}je:${arrivee}`)).lu).toContain("mode d'essai");
      expect(await lignes(e.parrain.uid)).toEqual([]);
    });
  });

  describe("les 2 heures", () => {
    it("20 minutes ensemble : 500 rendus, 1 000 gagnés, une fois à vie pour ce nouveau", async () => {
      const e = await enRoute();
      expect(await solde(e.parrain.uid)).toBe(1500);
      expect(messages(GENERAL).join()).toContain("Boïen a dit oui !");
      expect(messages(GENERAL).join()).not.toContain("Tu es d'accord");
      // Un second oui ne prend rien de plus.
      expect((await e.repondre(true)).lu).toContain("trop tard");
      ensemble(e);
      await tours(10);
      expect(messages(VOCAL)).toHaveLength(1);
      expect(messages(VOCAL)[0]).toContain("10 minutes sur 20");
      await tours(9);
      expect(await mission()).toMatchObject({ etat: "encours", ensemble: 19 });
      await tour();
      expect(await mission()).toMatchObject({ etat: "reussie", ensemble: 20 });
      await tours(3);
      expect(messages(VOCAL)).toHaveLength(1);
      expect(messages(VOCAL)[0]).toContain("Mission accomplie");
      expect(messages(GENERAL)).toHaveLength(1);
      expect(messages(GENERAL)[0]).toContain("Jod l'accueille");
      expect(await solde(e.parrain.uid)).toBe(3000);
      expect(await lignes(e.parrain.uid)).toEqual(["parrain_mise -500", "parrain_rendu 500", "parrain_gain 1000"]);
      const releve = JSON.stringify(await commeMembre(db, e.parrain.uid, "select public.get_releve_stateres(30) as r"));
      for (const nature of ["parrain_mise", "parrain_rendu", "parrain_gain"]) expect(releve).toContain(nature);

      // Le même joueur revient deux jours plus tard : salué, mais plus de parrain.
      await db.query("update internal.arrivees set arrive_le = arrive_le - interval '2 days' where true");
      const retour = arriver(e.nouveau, "Boïen");
      await tour();
      expect(messages(GENERAL).at(-1)).not.toContain(`${PREFIXE}je:`);
      expect((await cliquer(e.parrain.id, `${PREFIXE}je:${retour}`)).lu).toContain("déjà");
    });

    it("toutes les images se dessinent", async () => {
      images = true;
      const e = await engage();
      const oui = await e.repondre(true);
      ensemble(e);
      const un = await tour();
      expect(un.appels.filter((a) => a.chemin === `/channels/${VOCAL}/messages`).map((a) => a.fichiers.length)).toEqual([1]);
      await db.query("update internal.parrain_missions set ensemble = 19 where etat = 'encours'");
      const fin = await tour();
      expect(fin.appels.filter((a) => a.methode === "POST" && a.chemin.endsWith("/messages")).map((a) => a.fichiers.length)).toEqual([1]);
      expect([...oui.journal, ...un.journal, ...fin.journal]).toEqual([]);
    }, 30_000);

    it("deux passages croisés : une minute n'en vaut pas deux, et la réussite ne paie qu'une fois", async () => {
      const e = await enRoute();
      ensemble(e);
      await reculer(1);
      await Promise.all([accueilTic(b().deps), accueilTic(b().deps)]);
      expect((await mission())!.ensemble).toBe(1);
      expect(messages(VOCAL)).toHaveLength(1);
      await db.query("update internal.parrain_missions set ensemble = 19 where etat = 'encours'");
      await reculer(1);
      await Promise.all([accueilTic(b().deps), accueilTic(b().deps)]);
      await db.query("select internal.parrain_finir($1, 'reussie', null)", [e.id]);
      expect(await solde(e.parrain.uid)).toBe(3000);
      await expect(db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'parrain_gain', 1000, $2)", [e.parrain.uid, `parrain/${e.id}`])).rejects.toThrow();
    });

    it("le casque coupé, le salon des absents ou deux salons différents ne comptent pas", async () => {
      const e = await enRoute();
      ensemble(e);
      vocal.set(e.nouveau, { salon: VOCAL, sourd: true });
      await tour();
      vocal.set(e.nouveau, { salon: AUTRE_VOCAL });
      await tour();
      expect(await mission()).toMatchObject({ ensemble: 0, attente: 2 });
      vocal.set(e.parrain.id, { salon: ABSENTS });
      vocal.set(e.nouveau, { salon: ABSENTS });
      await tour();
      expect(await mission()).toMatchObject({ ensemble: 0, attente: 2 });
    });

    it("appeler le réveil plus souvent ne fait gagner aucune minute", async () => {
      const { id } = await enRoute();
      // Trente lectures en quinze minutes, une toutes les trente secondes.
      for (let i = 0; i < 30; i++) {
        await db.exec("update internal.parrain_missions set lu_le = lu_le - interval '30 seconds' where true");
        await rpc("parrain_releve", { p_mission: id, p_lecture: "ensemble", p_salon: null });
      }
      expect((await mission())!.ensemble).toBe(15);
    });

    it("le parrain attend seul : le nouveau est mentionné une fois, puis le parrain est libre au bout de 10 minutes", async () => {
      const e = await enRoute();
      vocal.set(e.parrain.id, { salon: VOCAL });
      await tours(9);
      const appels = messages(GENERAL).filter((m) => m.includes("t'attend en vocal"));
      expect(appels).toHaveLength(1);
      expect(appels[0]).toContain(`"users":["${e.nouveau}"]`);
      expect(appels[0]).toContain(`/channels/${SERVEUR}/${VOCAL}`);
      await tour();
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "absent" });
      await tour();
      expect(messages(e.parrain.id).join()).toContain("Boïen n'est pas venu. Tu as attendu 10 minutes");
      expect(messages(GENERAL)).toHaveLength(1);
      expect(messages(GENERAL)[0]).toContain(`${PREFIXE}je:${e.arrivee}`);
      expect([await solde(e.parrain.uid), await lignes(e.parrain.uid)]).toEqual([2000, ["parrain_mise -500", "parrain_rendu 500"]]);
    });

    it("le nouveau part avant la fin : 500 rendus, et l'attente repart de zéro à chaque retour", async () => {
      const e = await enRoute();
      ensemble(e);
      await tours(5);
      vocal.delete(e.nouveau);
      await tours(6);
      ensemble(e);
      await tour();
      expect(await mission()).toMatchObject({ etat: "encours", ensemble: 6, attente: 0 });
      vocal.delete(e.nouveau);
      await tours(11);
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "absent" });
      expect(messages(e.parrain.id).join()).toContain("Boïen est parti avant la fin. **Tu ne perds rien.**");
      expect(await solde(e.parrain.uid)).toBe(2000);
    });

    it("le nouveau quitte le serveur : 500 rendus", async () => {
      const e = await enRoute();
      membres.delete(e.nouveau);
      await tour();
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "quitte" });
      expect(messages(e.parrain.id).join()).toContain("a quitté le serveur");
      expect(await solde(e.parrain.uid)).toBe(2000);
    });

    it("le parrain ne vient pas : un rappel 30 minutes avant, puis 500 perdus, dit en privé seulement", async () => {
      const e = await enRoute();
      // Le robot a lu les vocaux chaque minute ; on saute à la 88e.
      await db.query("update internal.parrain_missions set fin = fin - interval '88 minutes', oui_le = oui_le - interval '88 minutes' where etat = 'encours'");
      await tour();
      expect(messages(e.parrain.id)).toEqual([]);
      await tours(2);
      expect(messages(e.parrain.id)).toHaveLength(1);
      expect(messages(e.parrain.id)[0]).toMatch(/Il reste (29|30) minutes, et il te manque 20 minutes en vocal avec Boïen/);
      await tours(31);
      expect(await mission()).toMatchObject({ etat: "ratee", raison: null });
      expect(messages(e.parrain.id)).toHaveLength(2);
      expect(messages(e.parrain.id)[1]).toContain("Les 2 heures sont passées");
      expect(messages(GENERAL).join()).not.toMatch(/perdu|Les 2 heures sont passées/);
      expect(messages(GENERAL)).toHaveLength(1);
      expect(messages(GENERAL)[0]).toContain(`${PREFIXE}je:${e.arrivee}`);
      expect([await solde(e.parrain.uid), await lignes(e.parrain.uid)]).toEqual([1500, ["parrain_mise -500"]]);
    });

    it("messages privés fermés : le rappel passe par le salon général, le raté ne se dit nulle part ailleurs", async () => {
      const e = await enRoute();
      refuse = (chemin) => chemin.startsWith(`/channels/${e.parrain.id}/`);
      await db.query("update internal.parrain_missions set fin = now() + interval '20 minutes' where etat = 'encours'");
      await tour();
      expect(messages(GENERAL).join()).toContain("Attention !");
      await db.query("update internal.parrain_missions set fin = now() where etat = 'encours'");
      await tours(8);
      expect((await mission())!.etat).toBe("ratee");
      expect(messages(GENERAL).join()).not.toContain("Les 2 heures sont passées");
    });

    it("une panne de lecture ne compte ni pour ni contre : la fin est repoussée d'autant", async () => {
      const e = await enRoute();
      vocal.set(e.nouveau, "panne");
      await db.query("update internal.parrain_missions set fin = now() + interval '5 minutes' where etat = 'encours'");
      await tours(40);
      expect(await mission()).toMatchObject({ etat: "encours", ensemble: 0, attente: 0 });
      ensemble(e);
      await tour();
      expect(await mission()).toMatchObject({ etat: "encours", ensemble: 1 });
      const { rows } = await db.query<{ m: number }>("select round(extract(epoch from fin - now()) / 60)::int as m from internal.parrain_missions where etat = 'encours'");
      expect(rows[0]!.m).toBe(4);
      await tours(3);
      expect((await mission())!.etat).toBe("encours");
    });

    it("deux heures sans pouvoir lire un vocal : la mission s'annule et les 500 sont rendus", async () => {
      const e = await enRoute();
      vocal.set(e.parrain.id, "panne");
      await tour(119);
      expect((await mission())!.etat).toBe("encours");
      await tour(2);
      expect(await mission()).toMatchObject({ etat: "rendue", raison: "panne" });
      expect(await solde(e.parrain.uid)).toBe(2000);
    });
  });

  it("le navigateur ne peut rien appeler ni lire", async () => {
    const { rows } = await db.query<{ nom: string }>(
      `select p.proname as nom from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where (p.proname like 'parrain%' or p.proname like 'arrivee%' or p.proname = 'accueil_gaulois') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
       union all select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'internal' and c.relkind = 'r' and (c.relname like 'parrain%' or c.relname like 'arrivees%') and (not c.relrowsecurity or has_table_privilege('authenticated', c.oid, 'select'))`,
    );
    expect(rows).toEqual([]);
  });
});
