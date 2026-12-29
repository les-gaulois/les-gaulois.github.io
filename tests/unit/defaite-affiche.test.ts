import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { EtatFinal } from "../../src/lib/carte-finale";
import { descriptionDeDefaite, messageDeDefaite, part, preparerDefaite, suivreLaPartie } from "../../src/lib/defaite-affiche";
import { attendSonRejeu, type Defaite } from "../../src/lib/defaites";
import { GazetteFonts } from "../../src/lib/gazette-image";
import { imagesDuFilm } from "../../src/lib/rejeu/film";
import { ouvrirFilmBrut, UNITES_DU_FILM } from "../../src/lib/rejeu/film-brut";
import { GAIN, PERTE } from "../../src/lib/victoire-affiche";

const [L, H] = [160, 100];
const TERRE = 0x83;
/** Une carte inventée, toute de terre : Alix à gauche, Bran au milieu, l'adversaire à droite prend tout Bran à la fin. */
const JOUEURS = [
  { n: 1, client: "c1", equipe: "Red", type: "HUMAN" },
  { n: 2, client: "c2", equipe: "Red", type: "HUMAN" },
  { n: 3, client: "c9", equipe: "Blue", type: "HUMAN" },
];
const depart = (i: number) => (i % L < 40 ? 1 : i % L < 80 ? 2 : 3);
const { pas, images } = imagesDuFilm(20);
const meta = { format: 1, partie: "abc123", commit: "a".repeat(40), largeur: L, hauteur: H, tours: 21, toursFiche: 21, empreintes: 2, joueurs: JOUEURS };
const varint = (sortie: number[], v: number) => {
  while (v >= 0x80) {
    sortie.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  sortie.push(v);
};
function film() {
  const octets: number[] = Array.from({ length: L * H }, () => TERRE);
  for (let k = 0; k < images; k++) {
    const cases = k === 0 ? Array.from({ length: L * H }, (_, i) => i) : k === images - 1 ? Array.from({ length: L * H }, (_, i) => i).filter((i) => depart(i) === 2) : [];
    varint(octets, cases.length);
    let avant = -1;
    for (const i of cases) {
      varint(octets, i - avant - 1);
      varint(octets, (k === 0 ? depart(i) : 3) * 2);
      avant = i;
    }
    // Une ville d'Alix à la première image, partie à la deuxième.
    varint(octets, k < 2 ? 1 : 0);
    if (k === 0) for (const v of [7 * 2 + 1, 0, 20, 20, 1, 1, 0]) varint(octets, v);
    if (k === 1) varint(octets, 7 * 2);
  }
  return ouvrirFilmBrut(JSON.stringify({ ...meta, film: { facteur: 1, largeur: L, hauteur: H, pas, images, unites: [...UNITES_DU_FILM] } }), gzipSync(Buffer.from(octets)), "abc123");
}
const etat = (): EtatFinal => ({ ...meta, format: 1, batiments: [], retombees: new Uint8Array(L * H), terrain: new Uint8Array(L * H).fill(TERRE), proprio: Uint16Array.from({ length: L * H }, (_, i) => (depart(i) === 1 ? 1 : 3)) }) as unknown as EtatFinal;
const bilan = (total: number) => ({ victoires: 2, defaites: 3, gagnes: total + 1, perdus: -1, total });
const defaite = (plus: Partial<Defaite> = {}): Defaite => ({
  id: "abc123", start: "2026-12-26T14:23:00.000Z", map: "World", seconds: 720, format: "Trios", gaulois: 2, players: 20, crew: [], unnamed: 0, outsiders: 0, rivals: ["UN"], clients: ["c1", "c2"], team: "Blue", perdus: -0.22,
  joueurs: [{ nom: "Bran", client: "c2", id: null, bilan: bilan(-0.5) }, { nom: "Alix", client: "c1", id: "p1", bilan: null }],
  ...plus,
});

describe("suivreLaPartie", () => {
  it("dit la part de chacun au plus haut et à la fin, qui est tombé et quand, et l'équipe au plus fort", () => {
    const s = suivreLaPartie(film(), new Set([1, 2]), new Set([1, 2]));
    expect(s.joueurs.get(1)).toMatchObject({ max: 0.25, fin: 0.25, tombe: null, x: 20 });
    expect(s.joueurs.get(2)).toMatchObject({ max: 0.25, fin: 0, tombe: images - 2, x: 60 });
    expect(s.auPlusFort[0]).toBe(1);
    // La carte où l'équipe est au plus fort garde Bran, tombé à la fin, voisin d'Alix : c'est elle qui choisit leurs bleus.
    expect([s.apogee[39], s.apogee[40]]).toEqual([1, 2]);
    expect(s.tenu.reduce((a, b) => a + b, 0)).toBe(80 * H);
  });
});

describe("l'affiche d'une défaite", () => {
  const commun = { defaite: defaite(), tag: "GAL", siteUrl: "https://exemple.test", fonts: new GazetteFonts(process.cwd()), root: process.cwd(), gaulois: new Map(), familiers: new Map() };
  it("se dessine avec la partie, puis en GIF", { timeout: 60_000 }, async () => {
    const a = await preparerDefaite({ ...commun, etat: etat(), ouvrirFilm: film });
    expect(a.carte).toBe(true);
    expect(await sharp(a.fixe).metadata()).toMatchObject({ width: 1600, height: 1018 });
    const gif = await sharp(await a.conquete(film(), 300), { animated: true }).metadata();
    expect(gif).toMatchObject({ format: "gif", pages: images + 2 });
  });
  it("fait suivre chaque pseudo, le laisse en gris à sa place une fois tombé, et nomme même qui n'a eu que quelques cases", { timeout: 60_000 }, async () => {
    // Six images. Alix passe de la gauche à la droite de la carte ; Bran perd tout à la troisième ; Caius n'a que douze cases, à la deuxième et à la troisième.
    const six = { pas, images: 6 };
    const caius = (i: number) => i % L >= 140 && i % L < 144 && i >= 50 * L && i < 53 * L;
    const maitre = (k: number, i: number) => (k > 0 && k < 3 && caius(i) ? 4 : k < 2 ? depart(i) : i % L >= 40 * Math.min(k - 1, 2) && i % L < 40 * Math.min(k - 1, 2) + 40 ? 1 : 3);
    const joueurs = [...JOUEURS, { n: 4, client: "c3", equipe: "Red", type: "HUMAN" }];
    const tours = pas * (six.images - 1) + 1;
    const entete = { ...meta, tours, toursFiche: tours, joueurs };
    const octets: number[] = Array.from({ length: L * H }, () => TERRE);
    for (let k = 0; k < six.images; k++) {
      const cases = Array.from({ length: L * H }, (_, i) => i).filter((i) => k === 0 || maitre(k, i) !== maitre(k - 1, i));
      varint(octets, cases.length);
      let avant = -1;
      for (const i of cases) {
        varint(octets, i - avant - 1);
        varint(octets, maitre(k, i) * 2);
        avant = i;
      }
      varint(octets, 0);
    }
    const lire = () => ouvrirFilmBrut(JSON.stringify({ ...entete, film: { facteur: 1, largeur: L, hauteur: H, ...six, unites: [...UNITES_DU_FILM] } }), gzipSync(Buffer.from(octets)), "abc123");
    const ecrits: { text: string; x: number; y: number; color?: string }[] = [];
    class Temoin extends GazetteFonts {
      override paths(t: Parameters<GazetteFonts["paths"]>[0]) {
        ecrits.push(t);
        return super.paths(t);
      }
    }
    const a = await preparerDefaite({
      ...commun,
      defaite: defaite({ clients: ["c1", "c2", "c3"], joueurs: [...defaite().joueurs, { nom: "Caius", client: "c3", id: null, bilan: null }] }),
      fonts: new Temoin(process.cwd()),
      etat: { ...etat(), ...entete, proprio: Uint16Array.from({ length: L * H }, (_, i) => maitre(5, i)) } as unknown as EtatFinal,
      ouvrirFilm: lire,
    });
    ecrits.length = 0;
    await a.conquete(lire(), 300);
    // Chaque texte est écrit deux fois, le contour en nuit puis la couleur : on ne garde que la couleur.
    const vus = (nom: string) => ecrits.filter((t) => t.text === nom && t.color !== "#06102E").map(({ x, y, color }) => ({ x, y, color }));
    const [alix, bran, petit] = [vus("Alix"), vus("Bran"), vus("Caius")];
    expect(alix).toHaveLength(6);
    expect(alix.at(-1)!.x).toBeGreaterThan(alix[0]!.x + 100);
    expect(new Set(alix.map((t) => t.color)).size).toBe(1);
    expect(bran).toHaveLength(6);
    expect(bran[0]!.color).toBe(alix[0]!.color);
    for (const t of bran.slice(2)) expect(t).toEqual({ x: bran[1]!.x, y: bran[1]!.y, color: "#C3CBDD" });
    expect(petit).toHaveLength(5);
    expect(petit.at(-1)).toEqual({ ...petit[0]!, color: "#C3CBDD" });
  });
  it("se dessine sans carte quand la partie ne s'est pas rejouée", { timeout: 60_000 }, async () => {
    const a = await preparerDefaite({ ...commun, etat: null, ouvrirFilm: () => null });
    expect(a.carte).toBe(false);
    expect(await sharp(a.fixe).metadata()).toMatchObject({ width: 1600, height: 1018 });
    await expect(a.conquete(film(), 300)).rejects.toThrow("pas de film");
  });
  it("garde au panneau le total, les points gagnés et les perdus, que l'affiche d'une victoire ne montre pas tous", { timeout: 60_000 }, async () => {
    const ecrits: Parameters<GazetteFonts["paths"]>[0][] = [];
    class Temoin extends GazetteFonts {
      override paths(t: Parameters<GazetteFonts["paths"]>[0]) {
        ecrits.push(t);
        return super.paths(t);
      }
    }
    await preparerDefaite({ ...commun, fonts: new Temoin(process.cwd()), etat: null, ouvrirFilm: () => null });
    const couleurs = (t: string) => [...new Set(ecrits.filter((e) => e.text === t).map((e) => e.color))];
    expect(ecrits.map((e) => e.text)).toEqual(expect.arrayContaining(["Leurs points sur 30 jours", "2 V  3 D"]));
    expect(["−0,50", "+0,50", "−1,00"].map(couleurs)).toEqual([[PERTE], [GAIN], [PERTE]]);
  });
  it("ne dit jamais nulle une part trop petite", () => {
    expect([part(0), part(0.0001), part(0.123)]).toEqual(["0 %", "moins de 0,1 %", "12,3 %"]);
  });
});

describe("le message d'une défaite", () => {
  it("dit les points de chacun, et garde le crédit même pour une grande équipe", () => {
    const alt = descriptionDeDefaite(defaite(), "GAL", { gif: true, carte: true });
    expect(alt).toContain("Bran : −0,50 (+0,50 gagnés, −1 perdus, 2 V 3 D) ; Alix : ses parties ne se lisent pas".replace("−1 perdus", "−1,00 perdus"));
    const foule = defaite({ joueurs: Array.from({ length: 40 }, (_, i) => ({ nom: `Gaulois au nom bien long ${i}`, client: `c${i}`, id: null, bilan: bilan(i) })) });
    for (const carte of [true, false]) {
      const long = descriptionDeDefaite(foule, "GAL", { gif: true, carte });
      expect(long.length).toBeLessThanOrEqual(1024);
      expect(long).toMatch(/de plus\. /);
      expect(long).toMatch(/OpenFront|openfrontio/);
    }
    expect(String(messageDeDefaite(foule, "GAL", "https://exemple.test", null)["content"]).length).toBeLessThanOrEqual(2000);
  });
  it("ne mentionne personne, en image comme en texte", () => {
    const d = defaite({ joueurs: [{ nom: "@everyone **x**", client: "c1", id: null, bilan: bilan(1) }] });
    const texte = messageDeDefaite(d, "GAL", "https://exemple.test", null);
    expect(texte["allowed_mentions"]).toEqual({ parse: [] });
    expect(String(texte["content"])).not.toContain("**x**");
    expect(messageDeDefaite(d, "GAL", "https://exemple.test", { alt: "a", filename: "d.gif" })["allowed_mentions"]).toEqual({ parse: [] });
  });
});

describe("attendSonRejeu", () => {
  it("attend une demi-heure au plus, et jamais un rejeu en panne", () => {
    const min = 60_000;
    expect(attendSonRejeu(new Set(), "a", 0, 20 * min)).toBe(true);
    expect(attendSonRejeu(new Set(), "a", 0, 31 * min)).toBe(false);
    expect(attendSonRejeu(new Set(["a"]), "a", 0, min)).toBe(false);
    expect(attendSonRejeu(null, "a", 0, min)).toBe(false);
  });
});
