/**
 * L'achat au marché depuis Discord, côté serveur (migration 20261226000300) : le fichier à coller, collé deux fois sur le banc
 * PGlite, puis la confirmation, l'achat, ses refus, et les messages à effacer.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-marche-discord";
import { baseDeTest, commeMembre, discordDe, migrations, nouveauMembre } from "./banc-pglite";

type R = Record<string, unknown>;
const SALON = "555566667777888899";
const TIC = "https://abcdefghijklmnopqrst.supabase.co/functions/v1/code-discord/marche/tic";
let db: PGlite;
let objets: string[] = [];
let message = 200000000000000000n;

const appel = async (requete: string, params: unknown[] = []): Promise<R> => (await db.query<{ r: R }>(`select ${requete} as r`, params)).rows[0]!.r;
const riche = async (solde: number, o: { valide?: boolean } = {}) => {
  const uid = await nouveauMembre(db, o);
  if (solde > 0) await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, solde]);
  return uid;
};
const solde = async (uid: string) => Number((await db.query<{ s: string }>("select coalesce((select solde from internal.stateres_soldes where user_id = $1), 0) as s", [uid])).rows[0]!.s);
const vendre = async (vendeur: string, objet: string, prix = 50): Promise<number> => {
  await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine, du_marche) values ($1, 'tete', $2, 1, 'achat', 0)", [vendeur, objet]);
  const r = await commeMembre<R>(db, vendeur, "select public.mettre_en_vente('tete', $1, $2) as r", [objet, prix]);
  expect(r["ok"]).toBe(true);
  return Number((await db.query<{ id: string }>("select max(id) as id from internal.marche_offres")).rows[0]!.id);
};
const noter = (id: number) => appel("public.marche_message_noter('offre', $1, $2, $3, $4)", [id, SALON, String(++message), TIC]);
const reveils = async () => Number((await db.query<{ n: string }>("select count(*) as n from net.appels")).rows[0]!.n);
const aEffacer = async () => ((await appel("public.marche_messages_a_effacer()"))["messages"] as { id: number }[]).map((m) => m.id);

beforeAll(async () => {
  db = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
  for (let fois = 0; fois < 2; fois++) {
    const r = await db.exec(texteAColler());
    expect((r.at(-1)!.rows[0] as { controle: string }).controle).toBe(ATTENDU);
  }
  // pg_net du banc ne fait rien : il note ici ses appels.
  await db.exec(`create table net.appels (url text);
    create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.appels values ($1); select 1::bigint $$;`);
  objets = (await db.query<{ objet: string }>("select objet from internal.gaulois_objets where emplacement = 'tete' and rarete = 'commun' and not gratuit order by objet")).rows.map((r) => r.objet);
}, 300_000);

describe("l'achat au marché depuis Discord, au serveur", () => {
  it("montre le prix, fait payer l'acheteur, paie le vendeur, et un second clic ne paie pas deux fois", async () => {
    const [vendeur, acheteur] = [await riche(0), await riche(500)];
    const id = await vendre(vendeur, objets[0]!);
    const discord = await discordDe(db, acheteur);
    expect(await appel("public.discord_offre($1, $2)", [discord, id])).toEqual({ ok: true, emplacement: "tete", objet: objets[0], prix: 50 });
    expect(await solde(acheteur)).toBe(500);
    for (let fois = 0; fois < 2; fois++) expect(await appel("public.discord_acheter_offre($1, $2)", [discord, id])).toEqual({ ok: true, emplacement: "tete", objet: objets[0], prix: 50 });
    expect([await solde(acheteur), await solde(vendeur)]).toEqual([450, 50]);
    const { rows } = await db.query("select 1 from internal.gaulois_inventaire where user_id = $1 and objet = $2", [acheteur, objets[0]]);
    expect(rows).toHaveLength(1);
    // L'appelant posé pour l'achat ne reste pas.
    expect((await db.query<{ u: string | null }>("select auth.uid() as u")).rows[0]!.u).toBeNull();
    const autre = await riche(500);
    expect(await appel("public.discord_acheter_offre($1, $2)", [await discordDe(db, autre), id])).toEqual({ ok: false, error: "offre_fermee" });
    expect(await solde(autre)).toBe(500);
  });

  it("refuse un Discord sans compte, un compte non validé, sa propre offre, un objet déjà possédé et un solde trop court, sans rien prendre", async () => {
    const vendeur = await riche(500);
    const id = await vendre(vendeur, objets[1]!, 80);
    const pauvre = await riche(30);
    const attente = await riche(500, { valide: false });
    const possede = await riche(500);
    await db.query("insert into internal.gaulois_inventaire (user_id, emplacement, objet, quantite, origine, du_marche) values ($1, 'tete', $2, 1, 'achat', 0)", [possede, objets[1]]);
    const cas: [string, string][] = [["999999999999999999", "sans_compte"], ["pas un numéro", "sans_compte"], [await discordDe(db, attente), "not_validated"], [await discordDe(db, vendeur), "offre_a_soi"], [await discordDe(db, possede), "deja_possede"], [await discordDe(db, pauvre), "solde_insuffisant"]];
    for (const [discord, error] of cas) {
      expect((await appel("public.discord_offre($1, $2)", [discord, id]))["error"], error).toBe(error);
      expect(await appel("public.discord_acheter_offre($1, $2)", [discord, id]), error).toEqual({ ok: false, error });
    }
    expect((await appel("public.discord_offre($1, $2)", [await discordDe(db, pauvre), id]))["manque"]).toBe(50);
    expect([await solde(vendeur), await solde(pauvre), await solde(possede)]).toEqual([500, 30, 500]);
  });

  it("rend à effacer le message d'une offre vendue sur le site, retirée ou finie, et réveille le robot ; jamais celui d'une offre ouverte", async () => {
    const [vendeur, acheteur] = [await riche(0), await riche(500)];
    const [vendue, retiree, finie, ouverte] = [await vendre(vendeur, objets[2]!), await vendre(vendeur, objets[3]!), await vendre(vendeur, objets[4]!), await vendre(vendeur, objets[5]!)];
    for (const id of [vendue, retiree, finie, ouverte]) expect(await noter(id)).toEqual({ ok: true, ouverte: true });
    expect(await appel("public.marche_message_voir('offre', $1)", [ouverte])).toEqual({ ok: true, ouverte: true, poste: true });
    expect(await aEffacer()).toEqual([]);
    const avant = await reveils();
    await commeMembre(db, acheteur, "select public.acheter_offre($1) as r", [vendue]);
    expect(await reveils()).toBe(avant + 1);
    // Rendu une fois par minute, autant de fois qu'il faut : une panne de Discord ne le fait pas oublier.
    for (let essai = 0; essai < 30; essai++) {
      expect(await aEffacer()).toEqual([vendue]);
      expect(await aEffacer()).toEqual([]);
      await db.query("update internal.marche_messages set dernier_essai = now() - interval '2 minutes' where annonce_id = $1", [vendue]);
    }
    await appel("public.marche_message_efface('offre', $1)", [vendue]);
    await commeMembre(db, vendeur, "select public.retirer_offre($1) as r", [retiree]);
    expect(await reveils()).toBe(avant + 2);
    // Lire le marché, qui fait le ménage à chaque fois, ne réveille rien.
    await commeMembre(db, vendeur, "select public.get_marche() as r");
    expect(await reveils()).toBe(avant + 2);
    await db.query("update internal.marche_offres set cree_le = now() - interval '15 days', expire_le = now() - interval '1 day' where id = $1", [finie]);
    expect((await aEffacer()).sort()).toEqual([retiree, finie].sort());
    for (const id of [retiree, finie]) await appel("public.marche_message_efface('offre', $1)", [id]);
    expect(await aEffacer()).toEqual([]);
    // Fermée avant que son message soit noté : le robot l'apprend aussitôt.
    const tardive = await vendre(vendeur, objets[6]!);
    await commeMembre(db, vendeur, "select public.retirer_offre($1) as r", [tardive]);
    expect(await noter(tardive)).toEqual({ ok: true, ouverte: false });
  });

  it("vend même quand pg_net est en panne", async () => {
    await db.exec("alter table net.appels rename to en_panne");
    try {
      const [vendeur, acheteur] = [await riche(0), await riche(500)];
      const id = await vendre(vendeur, objets[7]!);
      await noter(id);
      expect((await appel("public.discord_acheter_offre($1, $2)", [await discordDe(db, acheteur), id]))["ok"]).toBe(true);
    } finally {
      await db.exec("alter table net.en_panne rename to appels");
    }
  });

  it("n'ouvre ses fonctions qu'à la clé de service", async () => {
    for (const f of ["marche_message_voir(text,bigint)", "marche_message_noter(text,bigint,text,text,text)", "marche_messages_a_effacer()", "marche_message_efface(text,bigint)", "discord_offre(text,bigint)", "discord_acheter_offre(text,bigint)"]) {
      const { rows } = await db.query(`select has_function_privilege('anon', $1, 'execute') as a, has_function_privilege('authenticated', $1, 'execute') as m, has_function_privilege('service_role', $1, 'execute') as s`, [`public.${f}`]);
      expect(rows[0], f).toEqual({ a: false, m: false, s: true });
    }
  });
});
