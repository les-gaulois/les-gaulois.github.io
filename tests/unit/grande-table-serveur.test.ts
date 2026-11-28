/**
 * Le serveur de « La grande table » du casino (migration 20261129006000_casino_grande_table) fait foi. Sur le banc PGlite
 * (toutes les migrations du dépôt) : la valeur et le nom de chaque main, et des donnes entières, comparés au moteur
 * TypeScript (src/lib/village/casino/grande-table.ts) ; une partie jouée par des membres, de la file à la fin ; le temps qui
 * passe ; les statères (le casino ne prend rien) ; les refus, le mode GOD, les droits, et le fichier que colle le pilote.
 */
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { ATTENDU, NOM, texteAColler } from "../../scripts/a-coller-grande-table";
import {
  ABSENT_APRES,
  CAVE,
  DONNES_AU_PLUS,
  PARTIES_PAR_JOUR,
  TEMPS_DE_L_APPEL,
  TEMPS_DE_PAROLE,
  blindesDeLaDonne,
  gestesPermis,
  jouer,
  meilleureMain,
  nomDeLaMain,
  ouvrirLaDonne,
  type Donne,
  type Geste,
} from "../../src/lib/village/casino/grande-table";
import { carte, nombre } from "../../src/lib/village/casino/poker";
import type { EtatDeLaTable } from "../../src/lib/village/contrat-grande-table";
import { baseDeTest, commeMembre, migrations, nouveauMembre } from "./banc-pglite";

const LONG = 300_000;
const MIGRATION = `${NOM}.sql`;
let db: PGlite;

const lignes = async <T>(sql: string, params: unknown[] = []): Promise<T[]> => (await db.query<T>(sql, params)).rows;
const une = async <T>(sql: string, params: unknown[] = []): Promise<T> => (await lignes<{ r: T }>(sql, params))[0]!.r;

beforeAll(async () => {
  db = await baseDeTest();
}, LONG);

/** Un hasard d'essai, le même à chaque passage. */
function hasard(graine: number): () => number {
  let g = graine;
  return () => {
    g = (g * 1103515245 + 12345) % 2147483648;
    return g / 2147483648;
  };
}
const battre = (rnd: () => number): number[] => {
  const a = [...Array(52).keys()];
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

describe("les mains : la même valeur et le même nom qu'en TypeScript", () => {
  it(
    "800 mains de 5, 6 et 7 cartes",
    async () => {
      const rnd = hasard(7);
      const mains = Array.from({ length: 800 }, (_, k) => battre(rnd).slice(0, 5 + (k % 3)));
      const rangs = await lignes<{ v: number; nom: string }>(
        "select (internal.gt_meilleure(m) ->> 'valeur')::int as v, internal.gt_nom((internal.gt_meilleure(m) ->> 'valeur')::int) as nom from (select array(select jsonb_array_elements_text(x)::int) as m, o from jsonb_array_elements($1::jsonb) with ordinality t(x, o)) s order by o",
        [JSON.stringify(mains)],
      );
      mains.forEach((m, k) => {
        const ts = meilleureMain(m.map(carte));
        expect(rangs[k]!.v, `main ${m.join(",")}`).toBe(ts.valeur);
        expect(rangs[k]!.nom).toBe(nomDeLaMain(ts));
      });
      // Chaque sorte est sortie au moins une fois sauf, peut-être, la quinte flush.
      expect(new Set(rangs.map((r) => Math.floor(r.v / 16 ** 5))).size).toBeGreaterThanOrEqual(8);
    },
    LONG,
  );
});

interface DonneSql {
  texte: string;
  tapis: number[];
  mise: number[];
  engage: number[];
  couche: boolean[];
  a_qui: number | null;
  tour: string;
  tableau: number[];
  plus_haute: number;
  relance: number;
  fini: boolean;
  bouton: number;
  gains: { place: number; montant: number; pot: number; valeur: number | null }[];
}
const LIRE = "select x::text as texte, (x).tapis, (x).mise, (x).engage, (x).couche, (x).a_qui, (x).tour, (x).tableau, (x).plus_haute, (x).relance, (x).fini, (x).bouton, (x).gains from (select %s as x) s";
const lireSql = async (expr: string, params: unknown[]): Promise<DonneSql | null> => {
  const r = (await lignes<DonneSql>(LIRE.replace("%s", expr), params))[0]!;
  return r.texte === null ? null : r;
};
const pareil = (sql: DonneSql, ts: Donne, ou: string): void => {
  const par = <T>(f: (j: NonNullable<Donne["joueurs"][number]>) => T, vide: T): T[] => ts.joueurs.map((j) => (j ? f(j) : vide));
  expect(sql.tapis, `${ou} : tapis`).toEqual(par((j) => j.tapis, 0));
  expect(sql.mise, `${ou} : mises`).toEqual(par((j) => j.mise, 0));
  expect(sql.engage, `${ou} : engagés`).toEqual(par((j) => j.engage, 0));
  expect(sql.couche, `${ou} : couchés`).toEqual(par((j) => j.couche, false));
  expect(sql.a_qui, `${ou} : à qui`).toBe(ts.aQui);
  expect(sql.tour, `${ou} : tour`).toBe(ts.tour);
  expect(sql.tableau, `${ou} : tableau`).toEqual(ts.tableau.map(nombre));
  expect([sql.plus_haute, sql.relance, sql.fini, sql.bouton], `${ou} : enchères`).toEqual([ts.plusHaute, ts.relance, ts.fini, ts.bouton]);
  expect(
    sql.gains.map((g) => [g.place, g.montant, g.pot, g.valeur]),
    `${ou} : gains`,
  ).toEqual(ts.gains.map((g) => [g.place, g.montant, g.pot, g.main?.valeur ?? null]));
};

describe("les donnes : le moteur SQL suit le TypeScript coup par coup", () => {
  it(
    "120 donnes à 2 à 6 joueurs, gestes au hasard, tapis courts et pots d'à-côté",
    async () => {
      const rnd = hasard(20261128);
      let pas = 0;
      let cotes = 0;
      for (let k = 0; k < 120; k++) {
        const tapis = [0, 1, 2, 3, 4, 5].map((p) => (p < 2 || rnd() < 0.6 ? 20 + Math.floor(rnd() * 400) : 0));
        const numero = 1 + Math.floor(rnd() * 15);
        const bouton = Math.floor(rnd() * 6) - 1;
        const paquet = battre(rnd);
        const ts = ouvrirLaDonne(tapis, numero, bouton, paquet);
        let sql = (await lireSql("internal.gt_ouvrir($1::int[], $2, $3, $4::int[])", [tapis, numero, bouton, paquet]))!;
        pareil(sql, ts, `donne ${k}, ouverture`);
        for (let garde = 0; !ts.fini && garde < 200; garde++) {
          const p = ts.aQui!;
          const g = gestesPermis(ts, p)!;
          const r = rnd();
          let geste: Geste;
          let montant = 0;
          if (r < 0.15 && g.coucher) geste = "coucher";
          else if (r < 0.32 && g.relancer) {
            geste = "relancer";
            montant = g.relancer.min + Math.floor(rnd() * (g.relancer.max - g.relancer.min + 1));
          } else if (r < 0.38) geste = "tapis";
          else if (g.parole) geste = "parole";
          else if (g.suivre !== null) geste = "suivre";
          else geste = "tapis";
          expect(jouer(ts, p, geste, montant)).toBe(true);
          sql = (await lireSql("internal.gt_jouer($1::internal.gt_donne, $2, $3, $4)", [sql.texte, p, geste, montant]))!;
          pareil(sql, ts, `donne ${k}, geste ${garde} (${geste} ${montant})`);
          pas++;
        }
        if (new Set(ts.gains.map((x) => x.pot)).size > 1) cotes++;
      }
      expect(pas).toBeGreaterThan(400);
      expect(cotes).toBeGreaterThan(3);
    },
    LONG,
  );

  it(
    "un geste qui n'est pas permis ne change rien",
    async () => {
      const d = (await lireSql("internal.gt_ouvrir(array[100, 100, 100, 0, 0, 0], 1, -1, array(select generate_series(0, 51)))", []))!;
      const autre = (d.a_qui! + 1) % 3;
      expect(await lireSql("internal.gt_jouer($1::internal.gt_donne, $2, 'parole', 0)", [d.texte, autre])).toBeNull();
      expect(await lireSql("internal.gt_jouer($1::internal.gt_donne, $2, 'parole', 0)", [d.texte, d.a_qui])).toBeNull();
      expect(await lireSql("internal.gt_jouer($1::internal.gt_donne, $2, 'relancer', 11)", [d.texte, d.a_qui])).toBeNull();
      expect(await lireSql("internal.gt_jouer($1::internal.gt_donne, $2, 'danser', 0)", [d.texte, d.a_qui])).toBeNull();
    },
    LONG,
  );
});

/* ---------- Une partie jouée par des membres ---------- */

async function membre(stateres = 5_000): Promise<string> {
  const uid = await nouveauMembre(db);
  if (stateres > 0) await db.query("insert into internal.stateres_mouvements (user_id, nature, montant, ref) values ($1, 'don', $2, 'essai')", [uid, stateres]);
  return uid;
}
const comme = <T>(uid: string, requete: string, params: unknown[] = []): Promise<T> => commeMembre<T>(db, uid, requete, params);
const etat = (uid: string): Promise<EtatDeLaTable> => comme<EtatDeLaTable>(uid, "select public.get_grande_table() as r");
const solde = async (uid: string): Promise<number> => une<number>("select coalesce((select solde from internal.stateres_soldes where user_id = $1), 0)::int as r", [uid]);
const remettreLaTable = async (): Promise<void> => {
  await db.query("delete from internal.grande_table_file where true");
  await db.query("update internal.grande_table set phase = 'repos', partie = null, jusqu_a = null where id");
};

describe("une partie entre membres", () => {
  it(
    "la file, l'appel, la cave, la partie jouée jusqu'au bout, les jetons rendus : le casino ne prend rien",
    async () => {
      await remettreLaTable();
      const [a, b, c, spectateur] = [await membre(), await membre(), await membre(), await membre()];
      const avant = (await Promise.all([a, b, c].map(solde))).reduce((x, y) => x + y, 0);
      for (const u of [a, b]) expect((await comme<EtatDeLaTable>(u, "select public.entrer_file_grande_table() as r")).ok).toBe(true);
      // Deux dans la file : la table appelle.
      let e = await etat(spectateur);
      expect(e.phase).toBe("appel");
      expect(e.file.map((f) => f.rang)).toEqual([1, 2]);
      // Le troisième arrive pendant l'appel : appelé lui aussi (les six premiers).
      await comme(c, "select public.entrer_file_grande_table() as r");
      const refus = await comme<{ ok: boolean; error: string }>(spectateur, "select public.prendre_place_grande_table() as r");
      expect(refus.error).toBe("pas_appele");
      for (const u of [a, b, c]) expect((await comme<EtatDeLaTable>(u, "select public.prendre_place_grande_table() as r")).ok).toBe(true);
      expect(await solde(a)).toBe(5_000 - 200);
      e = await etat(spectateur);
      expect(e.phase).toBe("jeu");
      expect(e.places.map((p) => p.tapis + p.mise).reduce((x, y) => x + y, 0)).toBe(600);
      expect(e.file).toEqual([]);
      // Le spectateur ne voit aucune carte ; chaque joueur ne voit que les siennes.
      expect(e.places.every((p) => p.cartes === null && p.aDesCartes)).toBe(true);
      const ea = await etat(a);
      expect(ea.places.filter((p) => p.cartes !== null).map((p) => p.moi)).toEqual([true]);
      // La partie : a pousse tout, les autres suivent ou disent parole ; les pauses des gains passent tout de suite.
      const joueurs = [a, b, c];
      let abattages = 0;
      for (let tour = 0; tour < 600; tour++) {
        await db.query("update internal.grande_table_parties set pause_jusqua = now() - interval '1 second' where pause_jusqua is not null");
        // L'un après l'autre : sur une seule connexion, l'identité de l'appel est un réglage de session.
        const vus: EtatDeLaTable[] = [];
        for (const u of joueurs) vus.push(await etat(u));
        if (vus[0]!.phase !== "jeu") break;
        if (vus[0]!.gains?.some((g) => g.main)) abattages++;
        const k = vus.findIndex((v) => v.moi.gestes);
        if (k < 0) {
          // Personne n'a la parole : seulement pendant la pause des gains, que la ligne du haut fait passer.
          expect(vus[0]!.gains, JSON.stringify({ a_qui: vus[0]!.a_qui, donne: vus[0]!.donne, places: vus[0]!.places.map((p) => [p.place, p.tapis, p.absent]) })).not.toBeNull();
          continue;
        }
        const g = vus[k]!.moi.gestes!;
        const geste: Geste = k === 0 ? (g.relancer || !g.parole ? "tapis" : "parole") : g.parole ? "parole" : g.suivre !== null ? "suivre" : "tapis";
        const r = await comme<EtatDeLaTable>(joueurs[k]!, "select public.jouer_grande_table($1, $2, $3, $4) as r", [vus[k]!.partie, vus[k]!.donne, geste, 0]);
        expect(r.ok, JSON.stringify(r)).toBe(true);
      }
      e = await etat(spectateur);
      expect(e.phase).toBe("fin");
      expect(e.resultats!.map((r) => r.rang)).toEqual([1, 2, 3]);
      expect(e.resultats!.reduce((x, r) => x + r.jetons, 0)).toBe(600);
      expect(abattages + (await une<number>("select count(*)::int as r from internal.grande_table_fil where partie = $1 and fait ->> 'quoi' = 'gain' and fait ->> 'main' is not null", [e.partie]))).toBeGreaterThan(0);
      const apres = (await Promise.all([a, b, c].map(solde))).reduce((x, y) => x + y, 0);
      expect(apres).toBe(avant);
      expect(e.fil.some((f) => f.quoi === "partie" && f.pseudo)).toBe(true);
      // La fin passe : la table attend de nouveau.
      await db.query("update internal.grande_table set jusqu_a = now() - interval '1 second' where id");
      expect((await etat(spectateur)).phase).toBe("repos");
    },
    LONG,
  );

  it(
    "le temps de parole : sans réponse, parole ou couché ; deux fois de suite, absent ; « Je reviens »",
    async () => {
      await remettreLaTable();
      const [a, b] = [await membre(), await membre()];
      for (const u of [a, b]) await comme(u, "select public.entrer_file_grande_table() as r");
      for (const u of [a, b]) await comme(u, "select public.prendre_place_grande_table() as r");
      let e = await etat(a);
      expect(e.phase).toBe("jeu");
      // Personne ne répond : le temps de chacun passe, l'un après l'autre.
      for (let k = 0; k < 12; k++) {
        await db.query(
          "update internal.grande_table_parties set depuis = now() - interval '21 seconds', pause_jusqua = case when pause_jusqua is null then null else now() - interval '1 second' end where id = (select partie from internal.grande_table where id)",
        );
        e = await etat(a);
        if (e.phase !== "jeu" || e.places.some((p) => p.absent)) break;
      }
      const absent = e.places.find((p) => p.absent)!;
      expect(absent).toBeTruthy();
      expect(e.fil.some((f) => f.quoi === "geste" && f.pseudo === absent.pseudo && (f.geste === "coucher" || f.geste === "parole"))).toBe(true);
      const uid = await une<string>("select user_id::text as r from internal.grande_table_places where partie = $1 and place = $2", [e.partie, absent.place]);
      e = await comme<EtatDeLaTable>(uid, "select public.revenir_grande_table() as r");
      expect(e.places.find((p) => p.place === absent.place)!.absent).toBe(false);
    },
    LONG,
  );

  it(
    "les refus : mode GOD, déjà assis, quitter la file rend la cave, limite du jour, table fermée",
    async () => {
      await remettreLaTable();
      const [a, b, c] = [await membre(), await membre(), await membre()];
      await db.query("insert into internal.village_god (user_id, sauvegarde) values ($1, '{}'::jsonb)", [c]);
      expect((await comme<{ error: string }>(c, "select public.entrer_file_grande_table() as r")).error).toBe("mode_god");
      await db.query("delete from internal.village_god where user_id = $1", [c]);
      // Prêt, puis parti avant la partie : la cave revient.
      for (const u of [a, b]) await comme(u, "select public.entrer_file_grande_table() as r");
      await db.query("insert into internal.grande_table_file (user_id, depuis) values ($1, now() + interval '1 hour')", [c]);
      await comme(a, "select public.prendre_place_grande_table() as r");
      expect(await solde(a)).toBe(4_800);
      await comme(a, "select public.quitter_file_grande_table() as r");
      expect(await solde(a)).toBe(5_000);
      // b et c lancent une partie ; b ne peut pas rentrer dans la file pendant qu'il joue.
      for (const u of [b, c]) await comme(u, "select public.prendre_place_grande_table() as r");
      expect((await etat(b)).phase).toBe("jeu");
      expect((await comme<{ error: string }>(b, "select public.entrer_file_grande_table() as r")).error).toBe("deja_assis");
      // Cinq parties dans la journée : c'est le plus.
      for (let k = 0; k < 5; k++) {
        const p = await une<number>("insert into internal.grande_table_parties (debut) values (now()) returning id as r");
        await db.query("insert into internal.grande_table_places (partie, place, user_id, nom, tapis) values ($1, 0, $2, 'a', 0)", [p, a]);
      }
      expect((await comme<{ error: string }>(a, "select public.entrer_file_grande_table() as r")).error).toBe("limite_du_jour");
      // Fermée : plus personne n'entre dans la file.
      await db.query("update internal.grande_table_ouverte set ouverte = false where id");
      const d = await membre();
      expect((await comme<{ error: string }>(d, "select public.entrer_file_grande_table() as r")).error).toBe("table_fermee");
      await db.query("update internal.grande_table_ouverte set ouverte = true where id");
    },
    LONG,
  );

  it(
    "ceux qui regardent, et les visiteurs qui ne voient rien",
    async () => {
      const u = await membre();
      const e = await etat(u);
      expect(e.ok).toBe(true);
      expect(e.regardent).toBeGreaterThanOrEqual(1);
      expect(await une<boolean>("select has_function_privilege('anon', 'public.get_grande_table()', 'execute') as r")).toBe(false);
      expect(await une<boolean>("select has_function_privilege('authenticated', 'public.prendre_place_grande_table()', 'execute') as r")).toBe(true);
      expect(await une<boolean>("select has_function_privilege('authenticated', 'internal.gt_avancer()', 'execute') as r")).toBe(false);
      expect(await une<boolean>("select has_function_privilege('authenticated', 'internal.gt_jouer(internal.gt_donne, integer, text, integer)', 'execute') as r")).toBe(false);
    },
    LONG,
  );
});

describe("les règles écrites à l'écran sont celles du serveur", () => {
  it(
    "cave, donnes, temps de parole, appel, absence, parties par jour, blindes",
    async () => {
      const r = await lignes<{ cave: number; donnes: number; parole: number; appel: number; absent: number; jour: number }>(
        "select internal.gt_cave() as cave, internal.gt_donnes_au_plus() as donnes, extract(epoch from internal.gt_temps_de_parole())::int as parole, extract(epoch from internal.gt_temps_de_l_appel())::int as appel, internal.gt_absent_apres() as absent, internal.gt_parties_par_jour() as jour",
      );
      expect(r[0]).toEqual({ cave: CAVE, donnes: DONNES_AU_PLUS, parole: TEMPS_DE_PAROLE, appel: TEMPS_DE_L_APPEL, absent: ABSENT_APRES, jour: PARTIES_PAR_JOUR });
      const b = await lignes<{ b: number[] }>("select internal.gt_blindes(n) as b from generate_series(1, 20) n order by n");
      expect(b.map((x) => x.b)).toEqual(Array.from({ length: 20 }, (_, k) => blindesDeLaDonne(k + 1)));
    },
    LONG,
  );

  it(
    "chaque table de la grande table a sa sécurité par ligne (RLS)",
    async () => {
      const t = await lignes<{ nom: string; rls: boolean }>(
        "select c.relname as nom, c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'internal' and c.relkind = 'r' and c.relname like 'grande_table%' order by 1",
      );
      expect(t.map((x) => x.nom).sort()).toEqual(["grande_table", "grande_table_fil", "grande_table_file", "grande_table_ouverte", "grande_table_parties", "grande_table_places", "grande_table_regards"].sort());
      expect(t.filter((x) => !x.rls)).toEqual([]);
    },
    LONG,
  );

  it(
    "fermée pendant l'appel : plus de cave prise, celles déjà prises rendues, aucune partie ne commence",
    async () => {
      await remettreLaTable();
      const [a, b, c] = [await membre(), await membre(), await membre()];
      for (const u of [a, b, c]) await comme(u, "select public.entrer_file_grande_table() as r");
      await comme(a, "select public.prendre_place_grande_table() as r");
      expect(await solde(a)).toBe(4_800);
      await db.query("update internal.grande_table_ouverte set ouverte = false where id");
      expect((await comme<{ error: string }>(b, "select public.prendre_place_grande_table() as r")).error).toBe("table_fermee");
      await db.query("update internal.grande_table set jusqu_a = now() - interval '1 second' where id");
      const e = await etat(c);
      expect(e.phase).toBe("repos");
      expect(await solde(a)).toBe(5_000);
      expect(e.file.map((f) => f.pret)).toEqual([false, false, false]);
      await db.query("update internal.grande_table_ouverte set ouverte = true where id");
    },
    LONG,
  );
});

describe("le fichier que colle le pilote", () => {
  it(
    "s'installe sur une base sans la migration, deux fois sans rien changer, et le dit",
    async () => {
      expect(migrations()).toContain(MIGRATION);
      const base = await baseDeTest({ sauf: [MIGRATION] });
      for (let k = 0; k < 2; k++) {
        const r = await base.exec(texteAColler());
        const derniere = r.at(-1)!.rows[0] as { controle: string };
        expect(derniere.controle).toBe(ATTENDU);
      }
      await base.close();
    },
    LONG,
  );
});
