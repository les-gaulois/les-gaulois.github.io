import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { GAULOIS_LARGEUR, TENUE_DE_DEPART } from "../../src/lib/gaulois";
import { GazetteFonts } from "../../src/lib/gazette-image";
import { AFFICHE } from "../../src/lib/victoire-carte";
import { ratioEnMots } from "../../src/lib/victoire-decor";
import { banniereEnGrand, casesInconnues, finaleDeVictoire, gauloisSeul, type FinaleDeps, type Roi } from "../../src/lib/victoire-finale";
import { BANNIERES, dessinDeLaBanniere, dessinSansCadre } from "../../supabase/functions/code-discord/bannieres/index.ts";

const LARGEUR = 400;
const HAUTEUR = Math.round((LARGEUR * AFFICHE.hauteur) / AFFICHE.largeur);
const FONTS = new GazetteFonts(process.cwd());
const ALPHA: Roi = { name: "Alpha", id: "id-alpha", couleur: [20, 84, 255], banniere: BANNIERES[0]!.id, depart: { x: 300, y: 500 } };
async function finale(plus: Partial<FinaleDeps> = {}) {
  const ecrits: string[] = [];
  const fonts = Object.assign(Object.create(FONTS) as GazetteFonts, { paths: (t: Parameters<GazetteFonts["paths"]>[0]) => (ecrits.push(t.text), FONTS.paths(t)) });
  const sansRois = await sharp({ create: { width: LARGEUR, height: HAUTEUR, channels: 3, background: "#4785B5" } }).png().toBuffer();
  const images = await finaleDeVictoire({ sansRois, largeur: LARGEUR, place: AFFICHE.largeur, fonts, gaulois: new Map([["id-alpha", TENUE_DE_DEPART]]), familiers: new Map(), rois: [ALPHA], utilite: 244, ...plus });
  const points = (i: number) => sharp(images.at(i)!.png).raw().toBuffer();
  return { images, ecrits, points };
}
const differents = (a: Buffer, b: Buffer) => {
  const cases: [number, number][] = [];
  for (let p = 0; p < a.length; p += 3) if (a[p] !== b[p] || a[p + 1] !== b[p + 1] || a[p + 2] !== b[p + 2]) cases.push([(p / 3) % LARGEUR, Math.floor(p / 3 / LARGEUR)]);
  return cases;
};

describe("la fin du GIF d'une victoire", () => {
  it("écrit son nom et son score, sans redire qu'il est le plus utile, à la taille du GIF", async () => {
    const { images, ecrits } = await finale();
    expect(ecrits).toEqual(["Alpha", "244", "d'utilité"]);
    expect(await sharp(images[0]!.png).metadata()).toMatchObject({ width: LARGEUR, height: HAUTEUR });
    const ms = images.reduce((s, i) => s + i.ms, 0);
    expect(ms).toBeGreaterThan(7_000);
    expect(ms).toBeLessThan(10_000);
    expect((await finale({ utilite: null })).ecrits).toEqual(["Alpha"]);
  });
  it("cligne des yeux à la fin : seuls quelques points de son visage changent, puis reviennent", async () => {
    const { images, points } = await finale();
    expect(images.at(-2)!.ms).toBe(170);
    const [ouverts, clos, apres] = [await points(-3), await points(-2), await points(-1)];
    const yeux = differents(ouverts, clos);
    expect(yeux.length).toBeGreaterThan(0);
    expect(yeux.length).toBeLessThan(200);
    for (const [x] of yeux) expect(Math.abs(x - LARGEUR / 2)).toBeLessThan(30);
    // Les papiers qui tombent ne laissent aucune trace.
    expect(differents(ouverts, apres)).toEqual([]);
  });
  it("déroule sa bannière derrière lui ; sans elle, la carte assombrie", async () => {
    const [avec, sans] = [await finale(), await finale({ rois: [{ ...ALPHA, banniere: null }] })];
    const coin = async (f: typeof avec, i: number) => [...(await f.points(i)).subarray(45 * LARGEUR * 3, 45 * LARGEUR * 3 + 3)];
    const [ombre] = [await coin(sans, -1)];
    expect(ombre.every((c, k) => c < [71, 133, 181][k]!)).toBe(true);
    expect(await coin(avec, -1)).not.toEqual(ombre);
    // Une bannière que le catalogue ne connaît pas ne fait rien échouer.
    expect(await coin(await finale({ rois: [{ ...ALPHA, banniere: "inconnue" }] }), -1)).toEqual(ombre);
  });
  it("met les plus utiles à égalité côte à côte, et un inconnu ne cligne pas", async () => {
    const { ecrits } = await finale({ rois: [ALPHA, { ...ALPHA, name: "Beta", id: null, banniere: null, depart: null }] });
    expect(ecrits[0]).toBe("Alpha et Beta");
    const { images, points } = await finale({ rois: [{ ...ALPHA, id: null }] });
    expect(images.map((i) => i.ms)).not.toContain(170);
    expect(differents(await points(-2), await points(-1))).toEqual([]);
  });
});

describe("le Gaulois inconnu", () => {
  it("n'a que des gris et des points d'interrogation entiers, un seul en buste", () => {
    const cases = casesInconnues(false);
    const blanches = (c: readonly (string | null)[]) => c.flatMap((x, i) => (x === "#F0F4FF" ? [i] : []));
    // Un point d'interrogation a dix cases : la courbe, la tige et le point.
    expect(blanches(cases).length % 10).toBe(0);
    expect(blanches(cases).length).toBeGreaterThan(80);
    for (const c of cases) {
      if (!c || c === "#F0F4FF") continue;
      const [r, v, b] = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16));
      expect([v! - r!, b! - r!]).toEqual([6, 22]);
    }
    const buste = blanches(casesInconnues(true)).filter((i) => i < 38 * GAULOIS_LARGEUR);
    expect(buste).toHaveLength(90);
  });
  it("a les pieds au bas de son image", () => {
    const { points, largeur, hauteur } = gauloisSeul(casesInconnues(false), 2, false);
    expect(points.subarray((hauteur - 1) * largeur * 4).some((v) => v > 0)).toBe(true);
  });
});

describe("la bannière en grand", () => {
  it("remplit sa place sans son cadre, à un nombre entier de pixels par case", () => {
    // Une bannière commune n'a pas de cadre.
    const id = BANNIERES.find((b) => b.rarete === "legendaire")!.id;
    expect(dessinSansCadre(id)!.cases).not.toEqual(dessinDeLaBanniere(id)!.cases);
    const image = banniereEnGrand(id, 802, 420)!;
    expect(image.points).toHaveLength(802 * 420 * 4);
    expect(banniereEnGrand("inconnue", 10, 10)).toBeNull();
  });
});

describe("le ratio", () => {
  it("compte les victoires pour une défaite, et ne divise jamais par zéro", () => {
    expect(ratioEnMots({ victoires: 14, defaites: 4 })).toBe("Ratio 3,50");
    expect(ratioEnMots({ victoires: 3, defaites: 0 })).toBe("Aucune défaite");
  });
});
