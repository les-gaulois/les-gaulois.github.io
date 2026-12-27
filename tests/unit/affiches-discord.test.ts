import { describe, expect, it } from "vitest";
import {
  AFFICHES_PAR_PASSAGE,
  FLAMMES_PAR_PASSAGE,
  afficheDeLaFlamme,
  afficheDuPass,
  affichesPass,
  boostersEnMots,
  departDesFlammes,
  flammeEnMots,
  flammesAAnnoncer,
  flammesPass,
  lireReponseDesAffiches,
  loterieDeLImage,
  loterieEnMots,
  palierDeFlamme,
  passEnMots,
  type FlammesSendState,
  type LectureDesAffiches,
} from "../../src/lib/affiches-discord";
import { AFFICHE, LOTERIE, afficheCard, loterieCard } from "../../src/lib/affiches-image";
import { FLAMME, VUES_DE_LA_FLAMME, flammeQuiDanse } from "../../src/lib/flamme-serie";
import { fmtInt } from "../../src/lib/format";
import { TENUE_DE_DEPART } from "../../src/lib/gaulois";
import type { SerieEnCours } from "../../src/lib/serie-en-cours";

const T0 = "2026-12-20T18:00:00.000Z";
const T1 = "2026-12-20T20:00:00.000Z";
const serie = (victoires: number, o: Partial<SerieEnCours> = {}): SerieEnCours => ({ victoires, auMoins: false, depuis: victoires > 0 ? T0 : null, jusqua: victoires > 0 ? T1 : null, releve: T1, ...o });
const noms = new Map([
  ["a", "Brennos"],
  ["b", "Epona"],
  ["c", "Lug"],
  ["d", "Ogmios"],
  ["e", "Taranis"],
]);
const measure = (text: string, _font: string, size: number) => text.length * size * 0.6;

describe("la flamme de série", () => {
  it("s'allume à 5, puis compte par dizaines", () => {
    expect([0, 4, 5, 9, 10, 19, 20, 37].map(palierDeFlamme)).toEqual([0, 0, 5, 5, 10, 10, 20, 30]);
  });

  it("le premier passage note où en est chacun, sans rien annoncer", async () => {
    const envois: string[] = [];
    const r = await flammesPass({ stored: null, series: new Map([["a", serie(7)], ["b", serie(3)], ["c", serie(12, { auMoins: true })]]), noms, send: async (f) => (envois.push(f.id), true), log: () => {} });
    expect(envois).toEqual([]);
    // « c », pas encore sûre, attend : sa première lecture sûre sera notée sans annonce. « d » et « e » n'ont pas de série lue.
    expect(r.state).toEqual({ flammes: { a: { palier: 5, depuis: T0 } }, attente: ["c", "d", "e"] });
    const suite = flammesAAnnoncer(r.state!, new Map([["a", serie(7)], ["b", serie(3)], ["c", serie(13)], ["d", serie(2)]]), noms);
    expect(suite.annonces).toEqual([]);
    expect(suite.state).toEqual({ flammes: { a: { palier: 5, depuis: T0 }, c: { palier: 10, depuis: T0 } }, attente: ["e"] });
    // Une fois son départ noté, « d » s'annonce comme les autres.
    expect(flammesAAnnoncer(suite.state, new Map([["d", serie(5)]]), noms).annonces).toMatchObject([{ id: "d", allumage: true }]);
    expect(departDesFlammes(new Map(), noms)).toEqual({ flammes: {}, attente: ["a", "b", "c", "d", "e"] });
  });

  it("annonce l'allumage, puis chaque dizaine, jamais deux fois le même palier", () => {
    const vide: FlammesSendState = { flammes: {} };
    const un = flammesAAnnoncer(vide, new Map([["a", serie(6)]]), noms);
    expect(un.annonces).toMatchObject([{ id: "a", victoires: 6, palier: 5, allumage: true }]);
    const note: FlammesSendState = { flammes: { a: { palier: 5, depuis: T0 } } };
    expect(flammesAAnnoncer(note, new Map([["a", serie(9)]]), noms).annonces).toEqual([]);
    expect(flammesAAnnoncer(note, new Map([["a", serie(11)]]), noms).annonces).toMatchObject([{ palier: 10, allumage: false }]);
    // Une nouvelle série, après une défaite : la flamme se rallume.
    expect(flammesAAnnoncer(note, new Map([["a", serie(5, { depuis: T1 })]]), noms).annonces).toMatchObject([{ palier: 5, allumage: true }]);
    // Une série recalculée avec un début plus ancien reste la même.
    expect(flammesAAnnoncer(note, new Map([["a", serie(8, { depuis: "2026-12-19T10:00:00.000Z" })]]), noms).annonces).toEqual([]);
  });

  it("une série incertaine ou sans données attend, une série retombée s'efface", () => {
    const note: FlammesSendState = { flammes: { a: { palier: 5, depuis: T0 }, b: { palier: 5, depuis: T0 }, c: { palier: 5, depuis: T0 } } };
    const r = flammesAAnnoncer(note, new Map([["a", serie(12, { auMoins: true })], ["c", serie(0)]]), noms);
    expect(r.annonces).toEqual([]);
    expect(r.state.flammes).toEqual({ a: { palier: 5, depuis: T0 }, b: { palier: 5, depuis: T0 } });
  });

  it("n'annonce rien d'un membre sans pseudo public", () => {
    expect(flammesAAnnoncer({ flammes: {} }, new Map([["z", serie(8)]]), noms).annonces).toEqual([]);
  });

  it("trois affiches au plus par passage, et une affiche refusée repart", async () => {
    const series = new Map([["a", serie(5)], ["b", serie(6)], ["c", serie(7)], ["d", serie(8)]]);
    const envois: string[] = [];
    const r = await flammesPass({ stored: { flammes: {} }, series, noms, send: async (f) => (envois.push(f.id), true), log: () => {} });
    expect(envois).toEqual(["d", "c", "b"]);
    expect(envois).toHaveLength(FLAMMES_PAR_PASSAGE);
    expect(Object.keys(r.state!.flammes).sort()).toEqual(["b", "c", "d"]);
    const refus = await flammesPass({ stored: { flammes: {} }, series, noms, send: async (f) => f.id !== "c", log: () => {} });
    expect(refus.failed).toBe(true);
    expect(Object.keys(refus.state!.flammes)).toEqual(["d"]);
    // L'état s'écrit après chaque affiche acceptée.
    const ecrits: string[][] = [];
    await flammesPass({ stored: { flammes: {} }, series, noms, send: async () => true, note: (s) => ecrits.push(Object.keys(s.flammes).sort()), log: () => {} });
    expect(ecrits).toEqual([["d"], ["c", "d"], ["b", "c", "d"]]);
  });

  it("sans série lue, rien n'est noté", async () => {
    const r = await flammesPass({ stored: { flammes: { a: { palier: 5, depuis: T0 } } }, series: new Map(), noms, send: async () => true, log: () => {} });
    expect(r).toEqual({ state: null, failed: false, envoyees: 0 });
  });

  it("dit la série du moment, jamais un chiffre inventé", () => {
    const f = { id: "a", username: "Brennos", victoires: 6, palier: 5, allumage: true, le: T1, depuis: T0 };
    expect(flammeEnMots(f, "GAL")[0]).toBe("Brennos : 6 victoires d'affilée");
    const affiche = afficheDeLaFlamme(f, "GAL", null, null);
    expect(affiche).toMatchObject({ chiffre: "6", suite: "victoires d'affilée", kicker: "Sa flamme est allumée", flamme: true });
    expect(afficheDeLaFlamme({ ...f, allumage: false }, "GAL", null, null).kicker).toBe("Sa flamme grandit");
  });

  it("la flamme qui danse part du dessin du site et y revient", () => {
    expect(flammeQuiDanse(0)).toEqual(FLAMME);
    expect(flammeQuiDanse(VUES_DE_LA_FLAMME)).toEqual(FLAMME);
    for (let v = 0; v < VUES_DE_LA_FLAMME; v++) expect(flammeQuiDanse(v).cases).toHaveLength(FLAMME.cases.length);
    expect(flammeQuiDanse(1)).not.toEqual(FLAMME);
  });
});

const REPONSE = {
  ok: true,
  loteries: [
    {
      ref: "loterie/2026-12-22",
      tirage: "2026-12-22",
      tire_le: "2026-12-22T20:30:04+00:00",
      gagnants: [
        { rang: 2, gain: 1500, boosters: 2, nom: "Epona", discord: null, tenue: {}, banniere: null },
        { rang: 1, gain: 3000, boosters: 5, nom: "Brennos", discord: "brennos_", tenue: null, banniere: "ligne-de-front" },
        { rang: 4, gain: 10, nom: "Intrus" },
      ],
    },
    { ref: "autre/1", tire_le: "2026-12-22T20:30:04+00:00", gagnants: [] },
  ],
  pass: [
    { ref: "pass/saison-1/7", le: "2026-12-20T19:00:00+00:00", saison: "Saison 1", paliers: 30, emplacement: "tete", objet: "couronne-solstice", nom: "Gaulois n° 7", discord: null, tenue: TENUE_DE_DEPART, banniere: null },
    { ref: "pass/saison-1/8", le: "2026-12-20T19:00:00+00:00", saison: "Saison 1", paliers: 30, emplacement: "tete", objet: "objet-inconnu", nom: "X", tenue: {}, banniere: null },
  ],
};

describe("la loterie et le pass lus au serveur", () => {
  it("lit la réponse, range le podium et écarte ce qui est mal formé", () => {
    const lu = lireReponseDesAffiches(REPONSE)!;
    expect(lu.loteries).toHaveLength(1);
    expect(lu.loteries[0]!.gagnants.map((g) => [g.rang, g.nom, g.gain])).toEqual([
      [1, "@brennos_", 3000],
      [2, "Epona", 1500],
    ]);
    expect(lu.pass.map((p) => p.ref)).toEqual(["pass/saison-1/7"]);
    expect(lireReponseDesAffiches({ ok: false })).toBeNull();
    expect(lireReponseDesAffiches({ ok: true, loteries: [] })).toBeNull();
  });

  it("écrit les lots tels que le serveur les donne", () => {
    const l = lireReponseDesAffiches(REPONSE)!.loteries[0]!;
    expect(loterieEnMots(l)).toEqual([expect.stringContaining("Loterie du mardi"), `Or : @brennos_, ${fmtInt(3000)} statères et 5 boosters offerts.`, `Argent : Epona, ${fmtInt(1500)} statères et 2 boosters offerts.`]);
    expect(loterieDeLImage(l).gagnants[0]).toMatchObject({ rang: 1, lot: `${fmtInt(3000)} statères`, boosters: "et 5 boosters offerts" });
    expect([0, 1, 6].map(boostersEnMots)).toEqual(["", "et 1 booster offert", "et 6 boosters offerts"]);
  });

  it("le bout du pass nomme l'objet de saison et le pose sur le Gaulois", () => {
    const p = lireReponseDesAffiches(REPONSE)!.pass[0]!;
    expect(passEnMots(p).join(" ")).toContain("Couronne du solstice (Légendaire de saison)");
    const affiche = afficheDuPass(p);
    expect(affiche).toMatchObject({ chiffre: "30", suite: "Couronne du solstice", kicker: "Au bout du pass, saison 1" });
    expect(affiche.tenue?.["tete"]).toBe("couronne-solstice");
  });

  const serveur = (lecture: LectureDesAffiches, notes: string[][], panne = false) => ({
    lire: async () => lecture,
    noter: async (refs: readonly string[]) => {
      if (panne) throw new Error("panne");
      notes.push([...refs]);
    },
  });

  it("envoie, note au serveur et dans le cache, et ne renvoie pas ce que le cache connaît", async () => {
    const lu = lireReponseDesAffiches(REPONSE)!;
    const notes: string[][] = [];
    const etats: unknown[] = [];
    const envois: string[] = [];
    const now = new Date("2026-12-22T20:35:00.000Z");
    const deps = { now, sendLoterie: async (l: { ref: string }) => (envois.push(l.ref), true), sendPass: async (p: { ref: string }) => (envois.push(p.ref), true), sendPremiere: async (v: { ref: string }) => (envois.push(v.ref), true), note: (s: unknown) => etats.push(JSON.parse(JSON.stringify(s))), log: () => {} };
    const r = await affichesPass({ ...deps, serveur: serveur(lu, notes), stored: null });
    expect(r).toEqual({ failed: false, envoyees: 2 });
    expect(envois).toEqual(["loterie/2026-12-22", "pass/saison-1/7"]);
    expect(notes).toEqual([["loterie/2026-12-22", "pass/saison-1/7"]]);
    // Le serveur n'a pas noté : au passage suivant, le cache empêche le renvoi, et la note repart.
    const stored = etats.at(-1) as { envoyees: { ref: string; le: string }[] };
    const encore = await affichesPass({ ...deps, serveur: serveur(lu, notes), stored });
    expect(encore.envoyees).toBe(0);
    expect(envois).toHaveLength(2);
    expect(notes.at(-1)).toEqual(["loterie/2026-12-22", "pass/saison-1/7"]);
    expect(AFFICHES_PAR_PASSAGE).toBeGreaterThan(0);
  });

  it("un refus de Discord ne note pas cette affiche et ne retient pas les suivantes", async () => {
    const notes: string[][] = [];
    const r = await affichesPass({ serveur: serveur(lireReponseDesAffiches(REPONSE)!, notes), stored: null, now: new Date(T1), sendLoterie: async () => false, sendPass: async () => true, sendPremiere: async () => true, note: () => {}, log: () => {} });
    expect(r).toEqual({ failed: true, envoyees: 1 });
    expect(notes).toEqual([["pass/saison-1/7"]]);
  });

  it("sans la migration, ne fait rien et n'échoue pas", async () => {
    const r = await affichesPass({ serveur: serveur({ etat: "fonction-absente", warning: "pas collée" }, []), stored: null, now: new Date(T1), sendLoterie: async () => true, sendPass: async () => true, sendPremiere: async () => true, note: () => {}, log: () => {} });
    expect(r).toEqual({ failed: false, envoyees: 0 });
  });
});

describe("le dessin des affiches", () => {
  it("assez larges pour que Discord les montre en grand", () => {
    expect(AFFICHE.width / AFFICHE.height).toBeGreaterThanOrEqual(1.55);
    expect(LOTERIE.width / LOTERIE.height).toBeGreaterThanOrEqual(1.55);
  });

  it("l'affiche écrit le chiffre, la suite et l'adresse de sa page", () => {
    const f = { id: "a", username: "Brennos", victoires: 10, palier: 10, allumage: false, le: T1, depuis: T0 };
    const card = afficheCard(afficheDeLaFlamme(f, "GAL", null, null), "https://exemple.test", measure);
    const textes = card.texts.map((t) => t.text);
    expect(textes).toEqual(expect.arrayContaining(["10", "victoires d'affilée", "SÉRIE EN COURS", "Brennos"]));
    expect(textes.some((t) => t.endsWith("/membres"))).toBe(true);
  });

  it("le podium n'écrit un gagnant qu'une fois arrivé", () => {
    const l = loterieDeLImage(lireReponseDesAffiches(REPONSE)!.loteries[0]!);
    const tous = loterieCard(l, "https://exemple.test", measure).texts.map((t) => t.text);
    expect(tous).toEqual(expect.arrayContaining(["@brennos_", "Epona", `${fmtInt(3000)} statères`, "Les deux gagnants du tirage"]));
    const debut = loterieCard(l, "https://exemple.test", measure, [2]).texts.map((t) => t.text);
    expect(debut).toContain("Epona");
    expect(debut).not.toContain("@brennos_");
  });
});
