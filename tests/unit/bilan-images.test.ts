import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { dessinerLeBilan, difference, GIF_DU_BILAN, placeDeLaLoupe, TITRE_FIXE } from "../../src/lib/bilan-images";
import { GazetteFonts } from "../../src/lib/gazette-image";
import { comprimer, decomprimer, lireGif, poserLesChiffres, TRANSPARENT } from "../../supabase/functions/code-discord/bilan-gif";

const { largeur: W, hauteur: H } = GIF_DU_BILAN;
const root = process.cwd();
const fonts = new GazetteFonts(root);

describe("la compression des GIF du bilan", () => {
  it("rend exactement ce qu'on lui donne, petites suites comme grandes", () => {
    let graine = 7;
    const hasard = (n: number) => (graine = (graine * 1103515245 + 12345) & 0x7fffffff) % n;
    for (const [taille, couleurs] of [[1, 2], [2, 1], [254, 1], [600, 3], [5000, 256], [60_000, 256], [200_000, 2], [200_000, 17]] as const) {
      const points = Uint8Array.from({ length: taille }, () => hasard(couleurs));
      const octets = comprimer(points);
      const lu = decomprimer(octets, 0, taille);
      expect(Buffer.compare(lu.points, points), `${taille} points`).toBe(0);
      expect(lu.fin).toBe(octets.length);
    }
  });

  it("ne garde que ce qui change, sauf la zone à repeindre", () => {
    const avant = Uint8Array.from([1, 1, 1, 1, 1, 1]);
    const apres = Uint8Array.from([1, 1, 1, 1, 2, 1]);
    expect(difference(avant, apres, 3, 10)).toMatchObject({ x: 1, y: 1, w: 1, h: 1 });
    expect([...difference(avant, avant, 3, 10).points]).toEqual([TRANSPARENT]);
    expect(difference(avant, avant, 3, 10, { x: 0, y: 0, w: 2, h: 1 })).toMatchObject({ x: 0, y: 0, w: 2, h: 1 });
  });
});

describe("les images de /bilan", () => {
  it("la loupe se pose sur chaque hutte, puis revient par la gauche", () => {
    expect([0, 12, 24, 36].map((v) => placeDeLaLoupe(v).x)).toEqual([108, 408, 708, 1008]);
    expect(placeDeLaLoupe(47).x).toBeLessThan(placeDeLaLoupe(0).x);
  });

  it("garde le titre et les chiffres du début à la fin de l'animation, même quand un nuage passe", async () => {
    const site = await dessinerLeBilan("resume", root, fonts);
    const pose = poserLesChiffres(site, { titre: "17 points à voir", verifies: "338 salons et 114 rôles vérifiés", securite: "2", salons: "14", roles: "1", arrivee: "0" });
    // L'image tient sous la limite de Discord, et reste un GIF que d'autres savent lire.
    expect(pose.length).toBeLessThan(5_000_000);
    const { pages } = await sharp(pose, { pages: -1 }).metadata();
    expect(pages).toBeGreaterThan(48);
    const vue = (page: number, zone: { left: number; top: number; width: number; height: number }) => sharp(pose, { page }).extract(zone).removeAlpha().raw().toBuffer();
    const titre = { left: 180, top: 60, width: TITRE_FIXE.w - 180, height: TITRE_FIXE.h - 60 };
    const [debut, fin] = await Promise.all([vue(0, titre), vue(pages! - 1, titre)]);
    expect(Buffer.compare(debut, fin)).toBe(0);
    // Les trois autres chiffres, à leur fenêtre au début, y sont encore à la fin.
    for (const x of [352, 652, 952]) {
      const zone = { left: x, top: 470, width: 90, height: 100 };
      const [a, b] = await Promise.all([vue(0, zone), vue(pages! - 1, zone)]);
      expect(Buffer.compare(a, b), `fenêtre ${x}`).toBe(0);
    }
    // Les chiffres ne sont pas dans l'image publiée : elle est la même pour tous.
    const vierge = lireGif(site);
    const chiffres = lireGif(await avecTrousse(site, pose));
    expect(Buffer.compare(vierge.premiere.points, chiffres.premiere.points)).not.toBe(0);
  }, 60_000);

  it("écrit un ou deux chiffres sur l'image d'un sujet", async () => {
    const site = await dessinerLeBilan("roles", root, fonts);
    const [un, deux] = ["1", "12"].map((nombre) => poserLesChiffres(site, { nombre, point: nombre === "1" ? "point" : "points" }));
    expect(Buffer.compare(un!, deux!)).not.toBe(0);
    expect(await sharp(deux!).metadata()).toMatchObject({ width: W, height: H });
    expect(() => poserLesChiffres(site, { nombre: "x", point: "point" })).toThrow("tracé absent");
    expect(() => poserLesChiffres(new Uint8Array(900), {})).toThrow("GIF");
  }, 60_000);
});

/** Le GIF posé n'a plus de trousse : on lui rend celle du site pour le relire. */
async function avecTrousse(site: Uint8Array, pose: Uint8Array): Promise<Uint8Array> {
  const debut = 13 + 768 + 19;
  let fin = debut + 14;
  while (site[fin]! > 0) fin += 1 + site[fin]!;
  return Buffer.concat([pose.subarray(0, debut), site.subarray(debut, fin + 1), pose.subarray(debut)]);
}
