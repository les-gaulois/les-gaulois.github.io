/**
 * Le pass plus juste (29 novembre 2026, migration 20261129011000) : sur le banc PGlite de toutes les migrations du dépôt,
 * le fichier à coller (`scripts/a-coller-pass-sept-jours.ts`) rend une fois les missions et le défi prouvés de la saison,
 * puis la lecture du pass règle aujourd'hui et les sept jours d'avant, et la cible du défi d'un jour neuf est la médiane des
 * sept jours d'avant.
 */
import { describe, expect, it } from "vitest";
import { ATTENDU, NOM, VERSION, texteAColler } from "../../scripts/a-coller-pass-sept-jours";
import { baseDeTest, commeMembre, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = `${NOM}.sql`;
const empreinte = (n: number) => n.toString(16).padStart(64, "0");

describe("le pass sur sept jours", () => {
  it("est la migration du dépôt, n'efface rien, et le fichier à coller la contient telle quelle", () => {
    expect(migrations()).toContain(MIGRATION);
    expect(MIGRATION.startsWith(VERSION)).toBe(true);
    const sql = texteDeMigration(MIGRATION);
    expect(texteAColler()).toContain("create or replace function internal.sentier_regler_jour(p_user uuid, p_jour date) returns void");
    expect(sql).not.toMatch(/\b(delete from|drop table|drop column|truncate|alter table|update internal|update public)\b/i);
    expect(sql).toContain("revoke all on function internal.sentier_regler_jour(uuid, date) from public, anon, authenticated;");
  });

  it("collé après les autres migrations, rend ce qui est prouvé, puis règle une semaine à chaque lecture", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    const controle = async (): Promise<string> => {
      const r = await base.exec(texteAColler());
      return (r.at(-1)!.rows[0] as { controle: string }).controle;
    };

    // Aujourd'hui à Paris, et une saison d'essai qui va de 20 jours avant à 5 jours après ; les autres sont écartées.
    const A = (await base.query<{ j: string }>("select internal.sentier_jour(now())::text as j")).rows[0]!.j;
    const jour = (n: number) => new Date(Date.parse(`${A}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
    const midi = "($1::date + time '12:00') at time zone 'Europe/Paris'";
    await base.query("update internal.sentier_saisons set debut = debut - 2000, fin = fin - 2000 where true");
    await base.query("insert into internal.sentier_saisons (saison, nom, debut, fin, paliers, pas_par_palier) values ('essai-sept', 'Essai', $1::date - 20, $1::date + 5, 30, 30)", [A]);

    // Les missions de chaque jour posées à la main ; un défi de 5 points le jour J-6.
    const ouvrir = (n: number, missions: string[], defi: number | null = null) =>
      base.query("insert into internal.sentier_jours (jour, missions, defi) values ($1, $2, $3)", [jour(n), missions, defi]);
    await ouvrir(15, ["partie", "pochette", "vocal"]);
    await ouvrir(9, ["partie", "pochette", "vocal"]);
    await ouvrir(6, ["partie", "pochette", "vocal"], 5);
    await ouvrir(1, ["partie", "pochette", "vocal"]);

    const joueur = await nouveauMembre(base, { empreinte: empreinte(1) });
    const enAttente = await nouveauMembre(base, { empreinte: empreinte(2), valide: false });
    const autre = empreinte(3);
    let numero = 0;
    const victoire = async (n: number, points: number, ...empreintes: string[]) => {
      const partie = `essaiV${++numero}`;
      await base.query(`insert into internal.stateres_victoires (partie, debut, points, gaulois) values ($2, ${midi}, $3, 3)`, [jour(n), partie, points]);
      for (const e of empreintes) await base.query("insert into internal.stateres_presences (partie, empreinte) values ($1, $2)", [partie, e]);
    };
    const partieSansPoint = async (n: number, ...empreintes: string[]) => {
      const partie = `essaiP${++numero}`;
      await base.query(`insert into internal.sentier_parties (partie, debut) values ($2, ${midi})`, [jour(n), partie]);
      for (const e of empreintes) await base.query("insert into internal.sentier_presences (partie, empreinte) values ($1, $2)", [partie, e]);
    };
    const pochette = (uid: string, n: number) =>
      base.query(`insert into internal.stateres_mouvements (user_id, nature, montant, ref, cree_le) values ($2, 'pochette', -200, 'tete/bandeau', ${midi})`, [jour(n), uid]);

    // Ce qui a été fait sans ouvrir Mon Gaulois à temps : une victoire il y a 15 jours, une partie il y a 9 jours, une partie
    // il y a 6 jours (le clan y fait 6 points, le défi en demandait 5), le vocal hier. Le compte en attente fait pareil.
    await victoire(15, 1, empreinte(1), empreinte(2));
    await partieSansPoint(9, empreinte(1), empreinte(2));
    await partieSansPoint(6, empreinte(1), empreinte(2));
    await victoire(6, 6, autre);
    await base.query("insert into internal.sentier_vocal (user_id, jour) values ($1, $2), ($3, $2)", [joueur, jour(1), enAttente]);

    const gains = async (uid: string) =>
      (await base.query<{ jour: string; source: string }>("select jour::text as jour, source from internal.sentier_gains where user_id = $1 order by jour, source", [uid])).rows.map((g) => `${g.jour} ${g.source}`);
    expect(await gains(joueur)).toEqual([]);

    const ligne = `${ATTENDU} (5 missions et défis comptés)`;
    expect(await controle()).toBe(ligne);
    expect(await gains(joueur)).toEqual([`${jour(15)} mission/partie`, `${jour(9)} mission/partie`, `${jour(6)} defi`, `${jour(6)} mission/partie`, `${jour(1)} mission/vocal`]);
    expect(await gains(enAttente)).toEqual([]);
    // Recollé : rien de plus.
    expect(await controle()).toBe(ligne);

    // Les fonctions restent fermées aux membres.
    const ferme = (await base.query<{ r: boolean }>("select has_function_privilege('authenticated', 'internal.sentier_regler_jour(uuid,date)', 'execute') as r")).rows[0]!.r;
    expect(ferme).toBe(false);

    // Après l'installation : une pochette ouverte il y a 7 jours se compte encore à la lecture du pass ; une il y a 8 jours, non.
    await ouvrir(7, ["pochette", "partie", "vocal"]);
    await ouvrir(8, ["pochette", "partie", "vocal"]);
    await base.query("insert into internal.stateres_mouvements (user_id, nature, montant) values ($1, 'don', 1000)", [joueur]);
    await pochette(joueur, 7);
    await pochette(joueur, 8);
    const pass = await commeMembre<{ ok: boolean }>(base, joueur, "select public.get_mon_sentier() as r");
    expect(pass.ok).toBe(true);
    const apres = await gains(joueur);
    expect(apres).toContain(`${jour(7)} mission/pochette`);
    expect(apres).not.toContain(`${jour(8)} mission/pochette`);

    // La cible du défi d'un jour neuf : la médiane des sept jours d'avant (50), pas leur moyenne (100), 10 au moins ;
    // aucun défi si ces jours n'ont rien rapporté.
    const loin = "2031-03-10";
    const avant = (k: number) => new Date(Date.parse(`${loin}T12:00:00Z`) - k * 86_400_000).toISOString().slice(0, 10);
    const points = [20, 30, 40, 50, 60, 200, 300];
    for (const [k, p] of points.entries()) {
      await base.query(`insert into internal.stateres_victoires (partie, debut, points, gaulois) values ($2, ${midi}, $3, 3)`, [avant(k + 1), `essaiL${k}`, p]);
    }
    await base.query("select internal.sentier_ouvrir_jour($1::date)", [loin]);
    await base.query("select internal.sentier_ouvrir_jour(date '2032-06-01')");
    const defis = (await base.query<{ jour: string; defi: number | null }>("select jour::text as jour, defi from internal.sentier_jours where jour in ($1::date, date '2032-06-01') order by jour", [loin])).rows;
    expect(defis).toEqual([{ jour: loin, defi: 50 }, { jour: "2032-06-01", defi: null }]);
    await base.query(`insert into internal.stateres_victoires (partie, debut, points, gaulois) values ('essaiPetit', ${midi}, 3, 3)`, ["2033-01-01"]);
    await base.query("select internal.sentier_ouvrir_jour(date '2033-01-02')");
    expect((await base.query<{ defi: number }>("select defi from internal.sentier_jours where jour = date '2033-01-02'")).rows[0]!.defi).toBe(10);
  });
});
