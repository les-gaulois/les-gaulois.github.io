/**
 * Les Gaulois de ceux qui viennent (migration 20261129003000, 28 novembre 2026 : le QG entre dans « Mon Gaulois »), sur le
 * banc PGlite de toutes les migrations du dépôt. Une heure de jeu ou un « Je viens » donné avant la migration ne nomme que
 * celui qui avait choisi de se montrer, comme promis alors ; donné après, il nomme son auteur, par son nom de la vitrine,
 * sans sa photo Discord s'il ne la montre pas. Le mur et les parrains ne sont plus donnés.
 */
import { describe, expect, it } from "vitest";
import { parseQgTools } from "../../src/lib/compte/outils";
import { parseQg } from "../../src/lib/compte/qg";
import { baseDeTest, commeMembre, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = "20261129003000_gaulois_de_ceux_qui_viennent.sql";

type Visage = { name: string; role: string; avatar: string | null };
type Outils = { me: { nom: string | null }; plans: { hours: { count: number; faces: Visage[] }[] }; wall: unknown[]; mentors: unknown[] };
type Qg = { events: { going: number; faces: Visage[] }[]; wall: unknown[] };

describe("les Gaulois de ceux qui viennent", () => {
  it("ajoute sans rien vider, et ne donne la photo qu'à qui la montre", () => {
    expect(migrations()).toContain(MIGRATION);
    const sql = texteDeMigration(MIGRATION);
    expect(sql).not.toMatch(/drop table|drop column|truncate|raw_user_meta_data/i);
    expect(sql).toContain("'avatar', case when p.show_to_members then internal.discord_avatar(p.user_id) end");
    // Le mur et les parrains ne sont plus lus : ni GG, ni pseudo Discord des parrains.
    expect(sql).not.toMatch(/discord_name|internal\.member_face\(/);
  });

  it("nomme ceux qui annoncent après la migration, pas ceux d'avant qui ne se montraient pas", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: [MIGRATION] });
    const nommer = (uid: string, nom: string) => base.query("update public.profiles set display_name = $2 where user_id = $1", [uid, nom]);
    const avant = await nouveauMembre(base);
    const montre = await nouveauMembre(base);
    const lecteur = await nouveauMembre(base);
    await nommer(avant, "Avant");
    await nommer(montre, "Montre");
    await nommer(lecteur, "Lecteur");
    await base.query("update public.profiles set show_to_members = true where user_id = $1", [montre]);
    await base.query("insert into internal.mentors (user_id) values ($1)", [montre]);
    const heure = (await base.query<{ h: string }>("select (date_trunc('hour', now()) + interval '1 hour')::text as h")).rows[0]!.h;
    const evenement = (await base.query<{ id: number }>("insert into public.site_events (title, starts_at) values ('Soirée', now() + interval '1 day') returning id")).rows[0]!.id;
    for (const uid of [avant, montre]) {
      await base.query("insert into internal.play_plans (user_id, plays_at, updated_at) values ($1, $2, now() - interval '1 hour')", [uid, heure]);
      await base.query("insert into internal.event_attendance (event_id, user_id, created_at) values ($1, $2, now() - interval '1 hour')", [evenement, uid]);
    }

    await base.exec(texteDeMigration(MIGRATION));

    const apres = await nouveauMembre(base);
    await nommer(apres, "Apres");
    await base.query("insert into internal.play_plans (user_id, plays_at) values ($1, $2)", [apres, heure]);
    await base.query("insert into internal.event_attendance (event_id, user_id) values ($1, $2)", [evenement, apres]);
    // Un nom porté par personne : « Gaulois n° … », le nom de la vitrine.
    const sansNom = await nouveauMembre(base);
    await base.query("insert into internal.event_attendance (event_id, user_id) values ($1, $2)", [evenement, sansNom]);

    const outils = await commeMembre<Outils>(base, lecteur, "select public.get_qg_tools() as r");
    expect(outils.me.nom).toBe("Lecteur");
    expect(outils.wall).toEqual([]);
    expect(outils.mentors).toEqual([]);
    expect(outils.plans.hours).toHaveLength(1);
    expect(outils.plans.hours[0]!.count).toBe(3);
    expect(outils.plans.hours[0]!.faces.map((f) => f.name).sort()).toEqual(["Apres", "Montre"]);
    expect(outils.plans.hours[0]!.faces.find((f) => f.name === "Apres")!.avatar).toBeNull();
    expect(parseQgTools(outils)?.me.nom).toBe("Lecteur");

    const qg = await commeMembre<Qg>(base, lecteur, "select public.get_qg() as r");
    expect(qg.wall).toEqual([]);
    expect(qg.events[0]!.going).toBe(4);
    const noms = qg.events[0]!.faces.map((f) => f.name);
    expect(noms).toContain("Apres");
    expect(noms).toContain("Montre");
    expect(noms).not.toContain("Avant");
    expect(noms.some((n) => n.startsWith("Gaulois n° "))).toBe(true);
    expect(qg.events[0]!.faces.every((f) => f.name === "Montre" || f.avatar === null)).toBe(true);
    expect(parseQg(qg)?.events[0]?.faces).toHaveLength(3);
  });
});
