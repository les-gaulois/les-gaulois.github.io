/**
 * « Qui revient » (migration 20261129007000_village_retours, maquette validée par le pilote le 28 novembre 2026) : la
 * lecture de la réponse et ses mots (`src/lib/village/retours.ts`), puis, sur le banc PGlite de toutes les migrations du
 * dépôt, le fichier à coller collé après toutes les autres et la fonction jouée sur des membres d'essai dont les jours de
 * visite sont connus : chaque chiffre de l'écran est vérifié à la main, les droits aussi (officiers et au-dessus).
 */
import { describe, expect, it } from "vitest";
import { ATTENDU, NOM, VERSION, texteAColler } from "../../scripts/a-coller-village-retours";
import { estUnLundi, jourEtMoisEnMots, lireRetours, nomDeLArrivee, partEnMots, type Part, type PasEncore, type RetoursDuVillage } from "../../src/lib/village/retours";
import { baseDeTest, commeMembre, migrations, nouveauMembre, texteDeMigration } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = `${NOM}.sql`;

const EXEMPLE = {
  ok: true,
  lu_le: "2026-11-28T21:40:00.000+00:00",
  depuis: "2026-11-17",
  aujourdhui: "2026-11-28",
  gaulois: 45,
  septJours: 31,
  fideles: 11,
  partis: 12,
  jours: [
    { jour: "2026-11-27", venus: 21 },
    { jour: "2026-11-28", venus: 17 },
  ],
  arrivees: [
    { semaine: "avant", arrives: 32, lendemain: "pas_note", septJours: { revenus: 24, sur: 32 }, trenteJours: "trop_tot" },
    { semaine: "2026-11-17", arrives: 8, lendemain: { revenus: 6, sur: 8 }, septJours: { revenus: 5, sur: 7 }, trenteJours: "trop_tot" },
  ],
  usages: [{ partie: "casino", gaulois: 12 }],
};

describe("la lecture de « Qui revient »", () => {
  it("lit une réponse entière et refuse ce qui ne tient pas, sans rien deviner", () => {
    expect(lireRetours(EXEMPLE)?.septJours).toBe(31);
    expect(lireRetours({ ...EXEMPLE, depuis: "17 novembre" })).toBeNull();
    expect(lireRetours({ ...EXEMPLE, fideles: -1 })).toBeNull();
    expect(lireRetours({ ...EXEMPLE, jours: [{ jour: "2026-11-28", venus: 1.5 }] })).toBeNull();
    // Plus de revenus que de Gaulois à compter, une part vide ou une partie inconnue : illisible.
    expect(lireRetours({ ...EXEMPLE, arrivees: [{ ...EXEMPLE.arrivees[1], lendemain: { revenus: 9, sur: 8 } }] })).toBeNull();
    expect(lireRetours({ ...EXEMPLE, arrivees: [{ ...EXEMPLE.arrivees[1], lendemain: { revenus: 0, sur: 0 } }] })).toBeNull();
    expect(lireRetours({ ...EXEMPLE, arrivees: [{ ...EXEMPLE.arrivees[1], lendemain: "plus_tard" }] })).toBeNull();
    expect(lireRetours({ ...EXEMPLE, usages: [{ partie: "chaudron", gaulois: 1 }] })).toBeNull();
    expect(lireRetours({ ok: false, error: "forbidden" })).toBeNull();
  });

  it("dit chaque part et chaque date en mots", () => {
    expect(partEnMots({ revenus: 6, sur: 8 })).toBe("6 sur 8");
    expect(partEnMots("trop_tot")).toBe("trop tôt");
    expect(partEnMots("pas_note")).toBe("pas noté");
    expect(nomDeLArrivee("avant", "2026-11-17")).toBe("Avant le 17 nov.");
    expect(nomDeLArrivee("2026-11-23", "2026-11-17")).toBe("Semaine du 23 nov.");
    expect(jourEtMoisEnMots("2026-11-17")).toBe("17 novembre");
    expect([estUnLundi("2026-11-23"), estUnLundi("2026-11-17")]).toEqual([true, false]);
  });
});

type Retours = RetoursDuVillage & { ok: true };
type Reponse = { ok: boolean; error?: string };
const somme = (parts: (Part | PasEncore)[]) =>
  parts.reduce<Part>((t, p) => (typeof p === "object" ? { revenus: t.revenus + p.revenus, sur: t.sur + p.sur } : t), { revenus: 0, sur: 0 });

describe("get_village_retours sur le banc", () => {
  it("est la migration du dépôt, ne fait que lire, et le fichier à coller la contient telle quelle", () => {
    expect(migrations()).toContain(MIGRATION);
    const sql = texteDeMigration(MIGRATION);
    expect(texteAColler()).toContain("create or replace function public.get_village_retours() returns jsonb");
    expect(sql).toContain("perform internal.require_rank(2);");
    expect(sql).toContain("revoke all on function public.get_village_retours() from public, anon, authenticated;");
    expect(sql).toContain("revoke all on function internal.retours_venues() from public, anon, authenticated;");
    expect(sql).not.toMatch(/\b(insert into|update internal|update public|delete from|drop table|drop column|truncate|alter table|create table)\b/i);
    expect(sql).not.toMatch(/raw_user_meta_data|main_parties/);
  });

  it("collé après les autres migrations, compte juste ce que les membres ont fait, pour l'encadrement seulement", { timeout: LONG }, async () => {
    const base = await baseDeTest({ sauf: migrations().filter((m) => m >= MIGRATION) });
    const controle = async (): Promise<string> => {
      const r = await base.exec(texteAColler());
      return (r.at(-1)!.rows[0] as { controle: string }).controle;
    };

    // Le jour de Paris du banc : tout se pose en jours avant lui (A - n).
    const A = (await base.query<{ j: string }>("select internal.sentier_jour(now())::text as j")).rows[0]!.j;
    const jour = (n: number) => new Date(Date.parse(`${A}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
    const arriver = (uid: string, n: number) =>
      base.query("update internal.gaulois set created_at = ($2::date + time '12:00') at time zone 'Europe/Paris', updated_at = ($2::date + time '12:00') at time zone 'Europe/Paris' where user_id = $1", [uid, jour(n)]);
    const venir = async (uid: string, ...ns: number[]) => {
      for (const n of ns) await base.query("insert into internal.sentier_visites (user_id, jour) values ($1, $2)", [uid, jour(n)]);
    };

    const chef = await nouveauMembre(base, { gaulois: false });
    await base.query("update public.profiles set role = 'officer' where user_id = $1", [chef]);
    const simple = await nouveauMembre(base, { gaulois: false });

    const fidele = await nouveauMembre(base); // arrivé il y a 10 jours, revenu le lendemain, puis chaque jour de la semaine
    await arriver(fidele, 10);
    await venir(fidele, 9, 6, 5, 4, 3, 2, 1, 0);
    const parti = await nouveauMembre(base); // arrivé il y a 10 jours, jamais revenu
    await arriver(parti, 10);
    await venir(parti, 10);
    const recent = await nouveauMembre(base); // arrivé avant-hier, revenu hier, tenue changée hier
    await arriver(recent, 2);
    await venir(recent, 2, 1);
    await base.query("update internal.gaulois set updated_at = (($2::date + time '12:00') at time zone 'Europe/Paris') where user_id = $1", [recent, jour(1)]);
    const nouveau = await nouveauMembre(base); // arrivé aujourd'hui
    await arriver(nouveau, 0);
    await venir(nouveau, 0);
    const ancien = await nouveauMembre(base); // arrivé avant le premier jour noté, revenu il y a 5 jours
    await arriver(ancien, 40);
    await venir(ancien, 5);
    const enAttente = await nouveauMembre(base, { valide: false }); // pas validé : jamais compté
    await arriver(enAttente, 3);
    await venir(enAttente, 3, 2, 1, 0);

    // Ce qu'ils ont fait : un coup de casino (et un autre en mode GOD), deux achats (dont un d'un Gaulois pas venu).
    await base.query("insert into internal.casino_parties (user_id, jeu, god, mise, paris) values ($1, 'roue', false, 10, '{}'), ($2, 'roue', true, 10, '{}')", [fidele, recent]);
    for (const uid of [fidele, parti]) {
      await base.query("insert into internal.stateres_mouvements (user_id, nature, montant) values ($1, 'don', 1000)", [uid]);
      await base.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'achat', -100, 'tete/casque')", [uid]);
    }

    expect(await controle()).toBe(`${ATTENDU} (5 Gaulois, visites notées depuis le ${jour(10)})`);
    // Recollé : la même ligne.
    expect(await controle()).toBe(`${ATTENDU} (5 Gaulois, visites notées depuis le ${jour(10)})`);

    // Les droits : un visiteur et un membre simple n'y lisent rien.
    const anonyme = (await base.query<{ r: Reponse }>("select public.get_village_retours() as r")).rows[0]!.r;
    expect(anonyme).toEqual(expect.objectContaining({ ok: false, error: "not_signed_in" }));
    expect(await commeMembre<Reponse>(base, simple, "select public.get_village_retours() as r")).toEqual(expect.objectContaining({ ok: false, error: "forbidden" }));

    const r = await commeMembre<Retours>(base, chef, "select public.get_village_retours() as r");
    expect(r.ok).toBe(true);
    expect(lireRetours(r)).not.toBeNull();
    expect([r.depuis, r.aujourdhui, r.gaulois, r.septJours, r.fideles, r.partis]).toEqual([jour(10), A, 5, 4, 1, 1]);

    // Un jour par colonne, du premier jour noté à aujourd'hui, journée en cours comprise.
    expect(r.jours).toHaveLength(11);
    const venus = Object.fromEntries(r.jours.map((j) => [j.jour, j.venus]));
    expect([venus[jour(10)], venus[jour(9)], venus[jour(7)], venus[jour(5)], venus[jour(1)], venus[jour(0)]]).toEqual([1, 1, 0, 2, 2, 2]);

    // Les arrivées : l'ancien à part, « pas noté » le lendemain ; les autres, sur les seuls Gaulois déjà comptables.
    const [avant, ...semaines] = r.arrivees;
    expect(avant).toEqual({ semaine: "avant", arrives: 1, lendemain: "pas_note", septJours: { revenus: 1, sur: 1 }, trenteJours: { revenus: 1, sur: 1 } });
    expect(semaines.reduce((t, a) => t + a.arrives, 0)).toBe(4);
    expect(somme(semaines.map((a) => a.lendemain))).toEqual({ revenus: 2, sur: 3 });
    expect(somme(semaines.map((a) => a.septJours))).toEqual({ revenus: 1, sur: 2 });
    expect(semaines.every((a) => a.trenteJours === "trop_tot")).toBe(true);
    expect(semaines.map((a) => a.semaine)).toEqual([...semaines.map((a) => a.semaine)].sort());

    // Ce qu'ils ont fait, parmi les Gaulois venus ces 7 jours seulement.
    const fait = Object.fromEntries(r.usages.map((u) => [u.partie, u.gaulois]));
    expect(r.usages.map((u) => u.partie)).toEqual(["boosters", "loterie", "pass", "vestiaire", "duel", "casino", "boutique", "forge", "marche"]);
    expect(fait).toEqual({ boosters: 0, loterie: 0, pass: 0, vestiaire: 2, duel: 0, casino: 1, boutique: 1, forge: 0, marche: 0 });
  });
});

// Le fichier à coller ne se réécrit pas seul : la version et le nom suivent la migration.
it("le fichier à coller porte la version de la migration", () => {
  expect(MIGRATION.startsWith(VERSION)).toBe(true);
});
