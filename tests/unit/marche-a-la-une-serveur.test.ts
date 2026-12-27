/**
 * « À la une » du marché, côté serveur (migration 20261227000700) : le fichier à coller, collé deux fois sur le banc
 * PGlite, puis le paiement, les refus, les places, le remboursement, la fin et le ménage.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-marche-a-la-une";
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
const aEffacer = async () => ((await appel("public.marche_messages_a_effacer()"))["messages"] as { id: number }[]).map((m) => m.id);

beforeAll(async () => {
  db = await baseDeTest({ sauf: migrations().filter((m) => m >= `${NOM}.sql`) });
  for (let fois = 0; fois < 2; fois++) {
    const r = await db.exec(texteAColler());
    expect((r.at(-1)!.rows[0] as { controle: string }).controle).toBe(ATTENDU);
  }
    await db.exec(`create table net.appels (url text);
    create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$ insert into net.appels values ($1); select 1::bigint $$;`);
  objets = (await db.query<{ objet: string }>("select objet from internal.gaulois_objets where emplacement = 'tete' and rarete = 'commun' and not gratuit order by objet")).rows.map((r) => r.objet);
}, 300_000);

const PRIX = 100;
const NOUVEAU = "777777777777777777";
const payer = async (uid: string, id: number, prix = PRIX) => appel("public.discord_payer_une($1, $2, $3)", [await discordDe(db, uid), id, prix]);
const ranger = async () => {
  await db.query("update internal.marche_unes set dernier_essai = null");
  return appel("public.marche_unes_a_ranger()") as Promise<{ finies: R[]; anciens: R[] }>;
};
const enVente = async (i: number, argent = 500) => {
  const uid = await riche(argent);
  const id = await vendre(uid, objets[i]!);
  await noter(id);
  return { uid, id };
};
const vider = () => db.query("update internal.marche_unes set etat = 'finie', ancien_message = null, ancien_salon = null");

describe("« à la une » du marché, au serveur", () => {
  it("prend 100 statères au vendeur, une seule fois, garde le nouveau message et rend l'ancien à effacer", async () => {
    const { uid, id } = await enVente(0);
    const discord = await discordDe(db, uid);
    expect(await appel("public.discord_une($1, $2)", [discord, id])).toEqual({ ok: true, emplacement: "tete", objet: objets[0], prix: PRIX });
    expect(await solde(uid)).toBe(500);
    expect(await payer(uid, id, 50)).toEqual({ ok: false, error: "prix_change" });
    const r = await payer(uid, id);
    expect(r).toMatchObject({ ok: true, rarete: "commun", prix: 50, salon: SALON, message: String(message) });
    expect(Number(r["fin"]) * 1000 - Date.now()).toBeGreaterThan(23.9 * 3_600_000);
    expect(await payer(uid, id)).toMatchObject({ ok: true, deja: true, etat: "payee", une: r["une"], message: r["message"], fin: r["fin"] });
    expect(await solde(uid)).toBe(400);
    // Payée, pas encore postée : le site n'en dit rien.
    const lire = async () => ((await commeMembre<R>(db, uid, "select public.get_marche_a_la_une() as r")) as { objets: R[] }).objets;
    expect(await lire()).toEqual([]);
    expect(await appel("public.discord_une_posee($1, $2, $3)", [r["une"], SALON, NOUVEAU])).toEqual({ ok: true, ouverte: true, message: NOUVEAU });
    // Un second envoi croisé : le serveur garde le premier.
    expect(await appel("public.discord_une_posee($1, $2, $3)", [r["une"], SALON, "777777777777777778"])).toMatchObject({ ok: true, message: NOUVEAU });
    expect(await payer(uid, id)).toMatchObject({ deja: true, etat: "posee" });
    expect(await lire()).toMatchObject([{ emplacement: "tete", objet: objets[0] }]);
    expect(await appel("public.marche_message_voir('offre', $1)", [id])).toMatchObject({ poste: true, une: { rarete: "commun", fin: r["fin"] } });
    // L'ancien message : retenté tant qu'il n'est pas noté effacé.
    await db.query("update internal.marche_unes set cree_le = now() - interval '2 minutes' where id = $1", [r["une"]]);
    expect((await ranger()).anciens).toEqual([{ une: r["une"], salon: SALON, message: r["message"] }]);
    await appel("public.marche_une_rangee($1, 'ancien')", [r["une"]]);
    expect(await ranger()).toMatchObject({ finies: [], anciens: [] });
    // Posée, elle ne se rend plus.
    expect(await appel("public.discord_une_rendre($1)", [r["une"]])).toEqual({ ok: true, etat: "posee" });
    expect(await solde(uid)).toBe(400);
    // 24 heures plus tard : à remettre à la normale, puis finie.
    await db.query("update internal.marche_unes set cree_le = now() - interval '25 hours', fin = now() - interval '1 hour' where id = $1", [r["une"]]);
    expect(await lire()).toEqual([]);
    expect((await ranger()).finies).toEqual([{ une: r["une"], offre: id, salon: SALON, message: NOUVEAU, prix: 50, mention: discord }]);
    await appel("public.marche_une_rangee($1, 'finie')", [r["une"]]);
    expect((await ranger()).finies).toEqual([]);
    expect((await payer(uid, id))["ok"]).toBe(true);
    await vider();
  });

  it("refuse qui n'est pas le vendeur, un solde trop court, une seconde annonce, et une quatrième place", async () => {
    const [a, b, c, d] = [await enVente(1), await enVente(2), await enVente(3), await enVente(4)];
    const pauvre = await enVente(5, 30);
    expect(await payer(b.uid, a.id)).toEqual({ ok: false, error: "pas_le_vendeur" });
    expect(await appel("public.discord_une('999999999999999999', $1)", [a.id])).toEqual({ ok: false, error: "sans_compte" });
    expect(await payer(pauvre.uid, pauvre.id)).toEqual({ ok: false, error: "solde_insuffisant", manque: 70 });
    for (const v of [a, b, c]) expect((await payer(v.uid, v.id))["ok"]).toBe(true);
    const seconde = await vendre(a.uid, objets[6]!);
    await noter(seconde);
    expect(await payer(a.uid, seconde)).toEqual({ ok: false, error: "une_par_membre" });
    const plein = await payer(d.uid, d.id);
    expect(plein).toMatchObject({ ok: false, error: "complet" });
    expect(Number(plein["libre_le"])).toBeGreaterThan(Date.now() / 1000);
    expect(await solde(d.uid)).toBe(500);
    // Un objet retiré libère sa place, sans rien rendre.
    await commeMembre(db, a.uid, "select public.retirer_offre($1) as r", [a.id]);
    expect((await payer(d.uid, d.id))["ok"]).toBe(true);
    expect(await solde(a.uid)).toBe(400);
    await vider();
  });

  it("refuse une offre sans annonce au salon, ou qui finit avant les 24 heures", async () => {
    const uid = await riche(500);
    const id = await vendre(uid, objets[7]!);
    expect(await payer(uid, id)).toEqual({ ok: false, error: "sans_annonce" });
    await noter(id);
    await db.query("update internal.marche_offres set expire_le = now() + interval '3 hours' where id = $1", [id]);
    expect(await payer(uid, id)).toEqual({ ok: false, error: "offre_bientot_finie" });
    expect(await solde(uid)).toBe(500);
  });

  it("rend les statères une seule fois quand rien n'a pu être posté, même si le robot s'est arrêté", async () => {
    const { uid, id } = await enVente(8);
    const une = (await payer(uid, id))["une"];
    expect(await appel("public.discord_une_rendre($1)", [une])).toEqual({ ok: true, etat: "rendue" });
    expect(await appel("public.discord_une_rendre($1)", [une])).toEqual({ ok: true, etat: "rendue" });
    expect(await solde(uid)).toBe(500);
    // Un message posté trop tard est refusé : le robot le retire.
    expect(await appel("public.discord_une_posee($1, $2, $3)", [une, SALON, NOUVEAU])).toEqual({ ok: false, error: "rendue" });
    const oubliee = (await payer(uid, id))["une"];
    await ranger();
    expect(await solde(uid)).toBe(400);
    await db.query("update internal.marche_unes set cree_le = now() - interval '6 minutes' where id = $1", [oubliee]);
    expect(await ranger()).toMatchObject({ rendues: [{ offre: id, salon: SALON }] });
    expect(await solde(uid)).toBe(500);
  });

  it("vendue pendant l'envoi : le nouveau message est à effacer à son tour", async () => {
    const { uid, id } = await enVente(9);
    const acheteur = await riche(500);
    const une = (await payer(uid, id))["une"];
    // Ceux des essais d'avant sont déjà rendus ; il ne reste que celui-ci.
    await db.query("update internal.marche_messages set efface_le = now() where annonce_id <> $1", [id]);
    await commeMembre(db, acheteur, "select public.acheter_offre($1) as r", [id]);
    const ancien = String(message);
    expect(await aEffacer()).toEqual([id]);
    // Le robot efface l'ancien pendant que le nouveau est noté : son compte rendu arrive après, et ne touche pas au nouveau.
    expect(await appel("public.discord_une_posee($1, $2, $3)", [une, SALON, NOUVEAU])).toEqual({ ok: true, ouverte: false, message: NOUVEAU });
    await appel("public.marche_message_efface('offre', $1, $2)", [id, ancien]);
    expect(await aEffacer()).toEqual([id]);
    expect(await solde(uid)).toBe(450);
  });

  it("en mode GOD : rien ne se met à la une, et une mise payée avant se rend pour de vrai", async () => {
    const { uid, id } = await enVente(10);
    const une = (await payer(uid, id))["une"];
    await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, '{}'::jsonb)", [uid]);
    try {
      expect(await appel("public.discord_une_rendre($1)", [une])).toEqual({ ok: true, etat: "rendue" });
      expect(await solde(uid)).toBe(500);
      expect((await db.query("select 1 from internal.stateres_mouvements where user_id = $1 and nature = 'marche_une_rendue'", [uid])).rows).toHaveLength(1);
      expect(["mode_god", "offre_fermee"]).toContain((await payer(uid, id))["error"]);
    } finally {
      await db.query("delete from internal.village_god where user_id = $1", [uid]);
    }
  });

  it("n'ouvre au membre que la liste, et au robot que le reste", async () => {
    const robot = ["discord_une(text,bigint)", "discord_payer_une(text,bigint,integer)", "discord_une_posee(bigint,text,text)", "discord_une_rendre(bigint)", "marche_unes_a_ranger()", "marche_une_rangee(bigint,text)", "marche_message_voir(text,bigint)", "marche_message_efface(text,bigint,text)"];
    for (const f of [...robot, "get_marche_a_la_une()"]) {
      const { rows } = await db.query("select has_function_privilege('anon', $1, 'execute') as a, has_function_privilege('authenticated', $1, 'execute') as m", [`public.${f}`]);
      expect(rows[0], f).toEqual({ a: false, m: !robot.includes(f) });
    }
  });
});
