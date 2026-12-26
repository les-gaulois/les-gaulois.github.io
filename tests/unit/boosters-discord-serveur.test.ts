/**
 * Les boosters sur Discord, côté serveur (migration 20261226000200) : le fichier à coller, essayé deux fois sur le banc PGlite
 * de toutes les migrations ; un booster ouvert par le joueur lié à ce Discord, et lui seul ; le message privé du lundi, une
 * fois par tirage, à qui l'a demandé et a quelque chose à ouvrir.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-boosters-discord";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const MIGRATION = `${NOM}.sql`;
const REVEIL = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/code-discord/rappels/tic";
type Loose = Record<string, unknown>;

describe("les boosters sur Discord, au serveur", () => {
  let db: PGlite;
  const un = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;
  const boosters = (d: string, ouvrir: boolean) => un<Loose>("select public.discord_boosters($1, $2) as r", [d, ouvrir]);
  const rappel = (d: string, actif: boolean) => un<Loose>("select public.discord_rappel($1, $2, $3) as r", [d, actif, REVEIL]);
  const aEnvoyer = (n = 10) => un<{ rappels: Loose[]; reste: boolean }>("select public.rappels_a_envoyer($1) as r", [n]);
  const donner = (uid: string, jours: number) =>
    db.query("insert into internal.loterie_boosters (user_id, jour, tirage) select $1, internal.loterie_tirage_a_venir() - g, internal.loterie_tirage_a_venir() from generate_series(1, $2::int) g", [uid, jours]);
  /** Le vrai lundi soir dépend de l'heure du test : le reste se joue avec la porte ouverte ou fermée. */
  const porte = (ouverte: boolean) => db.exec(`create or replace function internal.rappels_ouverts(p_at timestamptz default now()) returns boolean language sql stable as $$ select ${ouverte} $$;`);

  beforeAll(async () => {
    db = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    for (let i = 0; i < 2; i++) expect(((await db.exec(texteAColler())).at(-1)!.rows[0] as { controle: string }).controle).toContain(ATTENDU);
  }, 300_000);

  it("n'efface aucune donnée existante, et n'ouvre rien aux membres ni aux visiteurs", async () => {
    expect(texteDeMigration(MIGRATION)).not.toMatch(/\b(drop table|drop column|truncate)\b/i);
    for (const f of ["discord_boosters(text,boolean)", "discord_rappel(text,boolean,text)", "rappels_a_envoyer(integer)", "rappel_rendu(text,text)"])
      for (const role of ["anon", "authenticated"]) expect(await un<boolean>("select has_function_privilege($1, $2, 'execute') as r", [role, `public.${f}`]), `${role} ${f}`).toBe(false);
  });

  it("le message part le lundi de 19 h à minuit à Paris, l'hiver comme l'été", async () => {
    const ouvert = (at: string) => un<boolean>("select internal.rappels_ouverts($1::timestamptz) as r", [at]);
    // Le lundi 28 décembre 2026 (UTC + 1), puis le lundi 6 juillet 2026 (UTC + 2).
    expect(await ouvert("2026-12-28T17:59:00Z")).toBe(false);
    expect(await ouvert("2026-12-28T18:00:00Z")).toBe(true);
    expect(await ouvert("2026-12-28T22:59:00Z")).toBe(true);
    expect(await ouvert("2026-12-28T23:00:00Z")).toBe(false);
    expect(await ouvert("2026-07-06T16:59:00Z")).toBe(false);
    expect(await ouvert("2026-07-06T17:00:00Z")).toBe(true);
    expect(await ouvert("2026-12-29T18:30:00Z")).toBe(false);
  });

  it("ouvre un booster à la fois, le plus ancien d'abord, et jamais celui d'un autre", async () => {
    const uid = await nouveauMembre(db);
    const autre = await nouveauMembre(db);
    await donner(uid, 2);
    await donner(autre, 1);
    const d = await discordDe(db, uid);
    const liste = (r: Loose) => (r["boosters"] as Loose[]).map((b) => b["ouvert"]);
    expect(liste(await boosters(d, false))).toEqual([false, false]);
    const premier = await boosters(d, true);
    expect(premier).toMatchObject({ ok: true, ouvert: true, or_billets: 5, rappel: false });
    expect(liste(premier)).toEqual([true, false]);
    // Le booster fermé ne dit rien de son contenu.
    expect((premier["boosters"] as Loose[])[1]).toMatchObject({ billets: null, ticket_or: null });
    expect(liste(await boosters(d, true))).toEqual([true, true]);
    expect(await boosters(d, true)).toMatchObject({ ok: true, ouvert: false });
    // Le site voit le même état.
    expect(await commeMembre<Loose>(db, uid, "select public.ouvrir_booster_loterie() as r")).toMatchObject({ ok: false, error: "aucun_booster" });
    expect(liste(await boosters(await discordDe(db, autre), false))).toEqual([false]);
  });

  it("refuse qui n'a pas de compte, pas de Gaulois, ou n'est pas validé", async () => {
    expect(await boosters("etat", true)).toMatchObject({ ok: false, error: "invalid_request" });
    expect(await boosters("999999999999999999", true)).toMatchObject({ ok: false, error: "no_account" });
    expect(await boosters(await discordDe(db, await nouveauMembre(db, { gaulois: false })), true)).toMatchObject({ ok: false, error: "no_gaulois" });
    const attente = await discordDe(db, await nouveauMembre(db, { valide: false }));
    expect(await boosters(attente, true)).toMatchObject({ ok: false, error: "not_validated" });
    expect(await rappel(attente, true)).toMatchObject({ ok: false, error: "not_validated" });
  });

  it("prévient une fois par tirage, seulement qui l'a demandé et a quelque chose à ouvrir", async () => {
    await porte(false);
    const [avec, sans, muet, pass] = [await nouveauMembre(db), await nouveauMembre(db), await nouveauMembre(db), await nouveauMembre(db)];
    await donner(avec!, 3);
    await donner(muet!, 3);
    // Un palier atteint et pas pris, sans booster : la saison en cours, quel que soit le jour du test.
    await db.exec("update internal.sentier_saisons set debut = internal.sentier_jour(now()) - 5, fin = internal.sentier_jour(now()) + 36 where saison = 'saison-1'; update internal.sentier_saisons set debut = internal.sentier_jour(now()) + 37, fin = internal.sentier_jour(now()) + 78 where saison = 'saison-2';");
    await db.query("insert into internal.sentier_gains (user_id, saison, jour, source, pas) values ($1, 'saison-1', internal.sentier_jour(now()), 'essai', 65)", [pass]);
    const d = { avec: await discordDe(db, avec!), sans: await discordDe(db, sans!), muet: await discordDe(db, muet!), pass: await discordDe(db, pass!) };
    expect(await rappel(d.avec, true)).toMatchObject({ ok: true, actif: true, deja: false });
    expect(await rappel(d.avec, true)).toMatchObject({ ok: true, actif: true, deja: true });
    await rappel(d.sans, true);
    await rappel(d.pass, true);
    expect((await aEnvoyer()).rappels).toEqual([]);

    await porte(true);
    expect(await un("select internal.rappels_restants() as r")).toBe(true);
    const envoi = await aEnvoyer();
    expect(envoi.reste).toBe(false);
    expect(envoi.rappels).toHaveLength(2);
    expect(envoi.rappels.find((r) => r["discord"] === d.avec)).toMatchObject({ boosters: 3, paliers: 0 });
    expect(envoi.rappels.find((r) => r["discord"] === d.pass)).toMatchObject({ boosters: 0, paliers: 2 });
    expect((await aEnvoyer()).rappels).toEqual([]);

    // Discord a refusé : deux autres essais, puis plus rien jusqu'au tirage suivant.
    for (const attendus of [1, 1, 0]) {
      await un("select public.rappel_rendu($1, 'echec') as r", [d.avec]);
      expect((await aEnvoyer()).rappels).toHaveLength(attendus);
    }
    // Arrêter puis reprendre le même soir ne fait pas repartir un message.
    expect(await rappel(d.pass, false)).toMatchObject({ ok: true, actif: false, deja: false });
    expect(await rappel(d.pass, false)).toMatchObject({ deja: true });
    await rappel(d.pass, true);
    expect((await aEnvoyer()).rappels).toEqual([]);

    // La semaine suivante, tout repart ; des messages privés fermés arrêtent le rappel.
    await db.exec("update internal.rappels_discord set tirage = tirage - 7, echecs_tirage = echecs_tirage - 7");
    const un1 = await aEnvoyer(1);
    expect(un1.rappels).toHaveLength(1);
    expect(un1.reste).toBe(true);
    expect((await aEnvoyer()).rappels).toHaveLength(1);
    await un("select public.rappel_rendu($1, 'ferme') as r", [d.avec]);
    expect(await boosters(d.avec, false)).toMatchObject({ rappel: false });
    expect(await un("select reveil_url as r from internal.rappels_reglages")).toBe(REVEIL);
  });

  it("ne note jamais une autre adresse de réveil que celle du robot", async () => {
    const d = await discordDe(db, await nouveauMembre(db));
    await un("select public.discord_rappel($1, true, 'https://ailleurs.exemple/rappels/tic') as r", [d]);
    expect(await un("select reveil_url as r from internal.rappels_reglages")).toBe(REVEIL);
  });
});
