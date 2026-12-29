import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import type { Bilan30Jours } from "../../src/lib/bilan-30-jours";
import { COULEUR_EQUIPE, COULEUR_GAULOIS, EtatFinalMeta, type EtatFinal, type Rgb } from "../../src/lib/carte-finale";
import { GazetteFonts, type CardText } from "../../src/lib/gazette-image";
import { imagesDuFilm } from "../../src/lib/rejeu/film";
import { ouvrirFilmBrut, UNITES_DU_FILM } from "../../src/lib/rejeu/film-brut";
import { compterBatiments, descriptionDeLAffiche, ALERTE, GAIN, gifOuAffiche, impacts, jusquAuxCotes, MAX_OCTETS_GIF, partDite, pointsSignes, preparerAffiche, rythmeDuGif, SANS_PSEUDO, suivreLesTerritoires } from "../../src/lib/victoire-affiche";
import { AFFICHE, cadrer, CADRE_DE_VICTOIRE, equipeGagnante, nuances, palette, peindre, poserBlocs, territoires, tramer, type Boite } from "../../src/lib/victoire-carte";
import type { Victory } from "../../src/lib/victoires";
import { TENUE_DE_DEPART } from "../../supabase/functions/code-discord/gaulois.ts";
import { familierDe } from "../../supabase/functions/code-discord/familiers/index.ts";

const TERRE = 0x80;
/** Le haut du pied d'une victoire. */
const PIED = AFFICHE.hauteur - CADRE_DE_VICTOIRE.bas;
const [L, H] = [160, 100];
/** Une carte inventée : une île au milieu d'une mer ; à gauche deux Gaulois et leur équipier, à droite un adversaire. */
const JOUEURS = [
  { n: 1, client: "c1", equipe: "Red", type: "HUMAN" },
  { n: 2, client: "c2", equipe: "Red", type: "HUMAN" },
  { n: 3, client: "c8", equipe: "Red", type: "HUMAN" },
  { n: 4, client: "c9", equipe: "Blue", type: "HUMAN" },
];
const proprietaire = (x: number, y: number) => (x < 10 || x >= 150 || y < 10 || y >= 90 ? 0 : x < 60 ? 1 : x < 90 ? (y < 50 ? 2 : 3) : 4);
const grille = () => {
  const terrain = new Uint8Array(L * H);
  const proprio = new Uint16Array(L * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < L; x++) {
      const n = proprietaire(x, y);
      if (n) [terrain[y * L + x], proprio[y * L + x]] = [TERRE | 3, n];
    }
  }
  return { terrain, proprio };
};
const BATIMENTS: [number, number, number, number, number, number][] = [
  [0, 20, 20, 1, 3, 0],
  [0, 25, 70, 1, 1, 1],
  [5, 70, 60, 3, 1, 0],
  [0, 120, 40, 4, 1, 0],
];
const etat = (): EtatFinal => ({ format: 1, partie: "abc123", commit: "a".repeat(40), largeur: L, hauteur: H, tours: 21, toursFiche: 21, empreintes: 2, joueurs: JOUEURS, batiments: BATIMENTS, retombees: new Uint8Array(L * H), ...grille() }) as EtatFinal;

const VICTOIRE: Victory = {
  id: "abc123",
  start: "2026-12-26T17:49:00.000Z",
  map: "World",
  seconds: 720,
  format: "Trios",
  gaulois: 3,
  players: 20,
  points: 4.9,
  crew: [{ name: "Alpha", id: "id-alpha" }, { name: "Beta", id: null }, { name: "Gamma", id: "id-gamma" }],
  unnamed: 1,
  outsiders: 0,
  rivals: ["UN"],
  clients: ["c1", "c2", "c3"],
  // Gamma a quitté la carte avant la fin : pas de territoire, son nom passe dans l'en-tête.
  postes: [{ name: "Alpha", id: "id-alpha", client: "c1" }, { name: "Beta", id: null, client: "c2" }, { name: "Gamma", id: "id-gamma", client: "c3" }],
  team: "Red",
};

const varint = (sortie: number[], v: number) => {
  while (v >= 0x80) {
    sortie.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  sortie.push(v);
};
/** Le film brut de la même partie : trois images, l'île se remplit de gauche à droite, une ville à la deuxième. */
function filmBrut(autre: (octets: number[]) => void = () => {}) {
  const { pas, images } = imagesDuFilm(20);
  const meta = { format: 1, partie: "abc123", commit: "a".repeat(40), largeur: L, hauteur: H, tours: 21, toursFiche: 21, empreintes: 2, joueurs: JOUEURS, film: { facteur: 1, largeur: L, hauteur: H, pas, images, unites: [...UNITES_DU_FILM] } };
  const { terrain, proprio } = grille();
  const octets: number[] = [...terrain];
  [[0, 40], [40, 90], [90, L]].forEach(([de, a], k) => {
    const changees = [...proprio.keys()].filter((i) => proprio[i] !== 0 && i % L >= de! && i % L < a!);
    varint(octets, changees.length);
    let avant = -1;
    for (const i of changees) {
      varint(octets, i - avant - 1);
      varint(octets, proprio[i]! * 2);
      avant = i;
    }
    varint(octets, k === 1 ? 1 : 0);
    if (k === 1) for (const v of [7 * 2 + 1, 0, 20, 20, 1, 1, 0]) varint(octets, v);
  });
  autre(octets);
  return { meta: JSON.stringify(meta), film: gzipSync(Uint8Array.from(octets)) };
}

const FONTS = new GazetteFonts(process.cwd());
/** Les vraies polices, en notant chaque texte écrit. */
function polices() {
  const ecrits: CardText[] = [];
  const fonts = Object.assign(Object.create(FONTS) as GazetteFonts, {
    paths: (t: CardText) => {
      ecrits.push(t);
      return FONTS.paths(t);
    },
  });
  return { fonts, ecrits, textes: () => ecrits.map((t) => t.text) };
}
const FAMILIER = "grand-duc";
const preparer = (fonts: GazetteFonts, v = VICTOIRE, bilans?: ReadonlyMap<string, Bilan30Jours>) =>
  preparerAffiche({ etat: etat(), victoire: v, siteUrl: "https://les-gaulois.github.io", fonts, root: process.cwd(), gaulois: new Map([["id-alpha", TENUE_DE_DEPART]]), familiers: new Map([["id-alpha", FAMILIER]]), bilans });
/** L'affiche de la même victoire, dessinée une seule fois pour tout le fichier : un dessin en pleine taille est ce qui coûte ici. */
let dessinee: Promise<{ affiche: Awaited<ReturnType<typeof preparer>>; ecrits: CardText[]; alAffiche: readonly CardText[] }> | undefined;
const afficheCommune = () =>
  (dessinee ??= (async () => {
    const { fonts, ecrits } = polices();
    const affiche = await preparer(fonts);
    return { affiche, ecrits, alAffiche: [...ecrits] };
  })());

describe("la carte de l'affiche", () => {
  const couleurs = new Map<number, Rgb>([[1, COULEUR_GAULOIS], [2, COULEUR_GAULOIS], [3, COULEUR_EQUIPE], [4, [200, 60, 40]]]);
  const nous = equipeGagnante(couleurs);
  it("reconnaît l'équipe gagnante, et donne une nuance à chacun", () => {
    expect([...nous]).toEqual([1, 2, 3]);
    const n = nuances(couleurs, nous, etat());
    expect(new Set([1, 2, 3].map((k) => String(n.get(k)))).size).toBe(3);
    expect(n.get(4)).toEqual([200, 60, 40]);
  });
  it("donne des bleus bien séparés à des voisins, même dans une grande équipe", () => {
    // Trente équipiers en damier de 6 sur 5 : chacun touche jusqu'à quatre autres.
    const [l, h] = [60, 50];
    const proprio = Uint16Array.from({ length: l * h }, (_, i) => 1 + Math.floor((i % l) / 10) + 6 * Math.floor(Math.floor(i / l) / 10));
    const equipe = new Map<number, Rgb>(Array.from({ length: 30 }, (_, i) => [i + 1, COULEUR_EQUIPE]));
    const n = nuances(equipe, new Set(equipe.keys()), { largeur: l, proprio });
    const loin = (a: number, b: number) => Math.hypot(...n.get(a)!.map((c, k) => c - n.get(b)![k]!));
    for (let k = 1; k <= 30; k++) {
      if (k % 6) expect(loin(k, k + 1), `${k} et ${k + 1}`).toBeGreaterThan(70);
      if (k <= 24) expect(loin(k, k + 6), `${k} et ${k + 6}`).toBeGreaterThan(70);
    }
  });
  it("montre la carte entière quand l'équipe est partout, un coin quand elle n'y tient que lui", () => {
    const { proprio } = grille();
    expect(cadrer({ largeur: L, hauteur: H, proprio }, new Set()).entiere).toBe(true);
    const grande = { largeur: 1000, hauteur: 600, proprio: new Uint16Array(600_000) };
    for (let y = 400; y < 500; y++) grande.proprio.fill(1, y * 1000 + 700, y * 1000 + 850);
    const vue = cadrer(grande, nous);
    expect(vue.entiere).toBe(false);
    // Le coin est en entier entre l'en-tête et le pied, et la vue ne sort pas de la carte.
    expect((700 - vue.x) / vue.ech).toBeGreaterThan(0);
    expect((850 - vue.x) / vue.ech).toBeLessThan(AFFICHE.largeur);
    expect((400 - vue.y) / vue.ech).toBeGreaterThanOrEqual(AFFICHE.haut);
    expect((500 - vue.y) / vue.ech).toBeLessThanOrEqual(AFFICHE.hauteur - AFFICHE.bas);
    expect(vue.x).toBeGreaterThanOrEqual(0);
    expect(vue.x + AFFICHE.largeur * vue.ech).toBeLessThanOrEqual(1000);
  });
  it("compte la part des terres et se tient au milieu du plus grand carré", () => {
    const e = etat();
    const t = territoires(e, new Set([1, 2]), cadrer(e, new Set()));
    expect(t.get(1)!.part).toBeCloseTo(50 / 140, 5);
    expect(t.get(2)!.part).toBeCloseTo((30 * 40) / (140 * 80), 5);
    expect(t.get(2)!.centre).toMatchObject({ cote: 30, x: 75 });
    expect(t.has(4)).toBe(false);
  });
  it("trace le front en clair contre l'adversaire, jamais entre équipiers, et laisse la mer", () => {
    const e = etat();
    const trame = tramer(e, { x: 0, y: 0, ech: 1 }, L, H);
    const image = peindre(trame, e.proprio, e.retombees, palette(couleurs, nous), 1);
    const en = (x: number, y: number) => [...image.subarray((y * L + x) * 3, (y * L + x) * 3 + 3)];
    expect(en(89, 30)).toEqual([240, 246, 255]);
    expect(en(59, 30)).not.toEqual([240, 246, 255]);
    expect(en(2, 2)).toEqual([...trame.fond.subarray((2 * L + 2) * 3, (2 * L + 2) * 3 + 3)]);
  });
  it("ne pose aucun bloc sur un autre, ni sur la petite carte, ni hors de sa zone", () => {
    const zone: Boite = { x: 12, y: 146, w: 1576, h: 696 };
    const mini: Boite = { x: 1300, y: 158, w: 250, h: 160 };
    const poses = poserBlocs(Array.from({ length: 10 }, (_, i) => ({ cx: 1290 + i * 5, cy: 250, w: 200, h: 170 })), zone, [mini]);
    const croise = (a: Boite, b: Boite) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    poses.forEach((a, i) => {
      expect(a.x >= zone.x && a.y >= zone.y && a.x + a.w <= zone.x + zone.w && a.y + a.h <= zone.y + zone.h).toBe(true);
      for (const b of [mini, ...poses.slice(i + 1)]) expect(croise(a, b)).toBe(false);
    });
  });
});

describe("les constructions venues du rejeu", () => {
  const lus = (batiments: unknown) => EtatFinalMeta.parse({ ...etat(), batiments }).batiments;
  it("compte les constructions finies de l'équipe, pas les chantiers ni celles des autres", () => {
    expect(compterBatiments(BATIMENTS, new Set([1, 2, 3]))).toEqual([1, 0, 0, 0, 0, 1, 0]);
  });
  it("des constructions illisibles manquent seulement : elles n'écartent pas la description de la carte", () => {
    expect(lus(BATIMENTS)).toEqual(BATIMENTS);
    for (const mauvais of ["x", [[9, 1, 1, 1, 1, 0]], [[0, -1, 1, 1, 1, 0]], [[0, 1, 1, 1, 1]], undefined]) expect(lus(mauvais)).toBeUndefined();
  });
});

describe("l'affiche", () => {
  it("nomme les seuls Gaulois de la victoire, avec leur part des terres, et porte tout le crédit", async () => {
    expect(familierDe(FAMILIER)).not.toBeNull();
    const { affiche, alAffiche: ecrits } = await afficheCommune();
    const textes = () => ecrits.map((t) => t.text);
    expect(await sharp(affiche.fixe).metadata()).toMatchObject({ format: "png", width: AFFICHE.largeur, height: AFFICHE.hauteur });
    expect(textes()).toEqual(expect.arrayContaining(["Alpha", "35,7 % des terres", "Beta", "10,7 % des terres", "avec Gamma, 1 Gaulois sans nom", "contre [UN]", "Victoire", "+4,90", "12 min"]));
    // L'équipier et l'adversaire tiennent des terres : leur nom ni leur identifiant n'y sont.
    expect(textes().join(" ")).not.toMatch(/c8|c9|id-/);
    expect(affiche.mots(6)).toMatch(/en nuances de bleu les terres de l'équipe des Gaulois, dans d'autres couleurs celles des adversaires\. À la fin : Alpha, 35,7 % des terres ; Beta, 10,7 % des terres\.$/);
    expect(affiche.mots(1)).not.toContain("Beta");
    // Sans bilans, pas de panneau.
    expect(textes().join(" ")).not.toContain("30 jours");
    const credit = textes().join(" ");
    for (const mention of ["© OpenFront and Contributors, CC BY-SA 4.0", "resources/maps/world", "creativecommons.org/licenses/by-sa/4.0"]) expect(credit).toContain(mention);
    // Rien ne dépasse des bords.
    for (const t of ecrits) {
      const w = FONTS.width(t.text, t.font, t.size);
      const x = t.anchor === "end" ? t.x - w : t.anchor === "middle" ? t.x - w / 2 : t.x;
      expect(x, t.text).toBeGreaterThanOrEqual(0);
      expect(x + w, t.text).toBeLessThanOrEqual(AFFICHE.largeur);
    }
  });
  it("tient avec de longs noms et de grands nombres, chiffres du pied compris", async () => {
    const { fonts, ecrits } = polices();
    const etatPlein = { ...etat(), batiments: Array.from({ length: 7_000 }, (_, i) => [i % 7, 20, 20, 1, 1, 0] as [number, number, number, number, number, number]) };
    const v = { ...VICTOIRE, seconds: 9_000, points: 123.45, gaulois: 38, players: 125, postes: VICTOIRE.postes!.map((p) => ({ ...p, name: "W".repeat(27) })) };
    await preparerAffiche({ etat: etatPlein, victoire: v, siteUrl: "https://les-gaulois.github.io", fonts, root: process.cwd(), gaulois: new Map(), familiers: new Map() });
    const pied = ecrits.filter((t) => t.y === PIED + 56 || t.y === PIED + 50).map((t) => {
      const de = t.x - (t.anchor === "end" ? FONTS.width(t.text, t.font, t.size) : 0);
      return [de, de + FONTS.width(t.text, t.font, t.size)] as const;
    }).sort((a, b) => a[0] - b[0]);
    pied.forEach(([, fin], i) => i + 1 < pied.length && expect(fin).toBeLessThanOrEqual(pied[i + 1]![0]));
    expect(pied.at(-1)![1]).toBeLessThanOrEqual(AFFICHE.largeur);
    // L'en-tête aussi : les chiffres en haut, leurs noms à la hauteur de la carte et des clans en face.
    for (const rangee of [[76, 82], [112, 122]]) {
      const mots = ecrits.filter((t) => rangee.includes(t.y)).map((t) => [t.x, t.x + FONTS.width(t.text, t.font, t.size)] as const).sort((a, b) => a[0] - b[0]);
      expect(mots.length).toBeGreaterThan(3);
      mots.forEach(([, fin], i) => i + 1 < mots.length && expect(fin).toBeLessThanOrEqual(mots[i + 1]![0]));
      expect(mots.at(-1)![1]).toBeLessThanOrEqual(AFFICHE.largeur);
    }
  });
  it("montre les points gagnés sur 30 jours des membres au pseudo public, du plus grand au plus petit, sans les perdus ni le total, à droite de la carte", async () => {
    const { fonts, ecrits, textes } = polices();
    const bilans = new Map<string, Bilan30Jours>([
      ["id-alpha", { victoires: 0, defaites: 2, gagnes: 0, perdus: -0.22, total: -0.22 }],
      ["id-gamma", { victoires: 14, defaites: 4, gagnes: 24.75, perdus: -0.9, total: 23.85 }],
    ]);
    const affiche = await preparer(fonts, VICTOIRE, bilans);
    expect(textes()).toEqual(expect.arrayContaining(["Points gagnés sur 30 jours", "+24,75", "Ratio 3,50", "0", "Ratio 0,00"]));
    // Les points perdus n'enlèvent rien au clan : ni eux ni la soustraction ne s'écrivent.
    for (const absent of ["Leurs points sur 30 jours", "+23,85", "−0,90", "−0,22"]) expect(textes()).not.toContain(absent);
    const total = (t: string) => ecrits.find((e) => e.text === t && e.font === "title")!;
    expect(total("+24,75").y).toBeLessThan(total("0").y);
    // Les points gagnés en vert, au panneau comme au pied ; un zéro reste blanc.
    const couleur = (t: string) => [...new Set(ecrits.filter((e) => e.text === t).map((e) => e.color))];
    expect(["+24,75", "+4,90"].map(couleur)).toEqual([[GAIN], [GAIN]]);
    expect(total("0").color).toBe("#FFFFFF");
    // Beta n'a pas de bilan, et rien ne dit pourquoi : nommé sur la carte seulement.
    expect(ecrits.filter((t) => t.text === "Beta" && t.anchor !== "middle")).toEqual([]);
    // Les noms posés sur la carte restent à gauche du panneau.
    for (const e of ecrits.filter((t) => t.anchor === "middle")) expect(e.x + FONTS.width(e.text, e.font, e.size) / 2).toBeLessThanOrEqual(AFFICHE.largeur - 430);
    expect(affiche.mots(6)).toContain("Alpha, 35,7 % des terres, 0 point gagné sur 30 jours");
    expect([pointsSignes(0), pointsSignes(1.5)]).toEqual(["0", "+1,50"]);
  });
  // Un dessin par test : trois à la suite dépassaient le délai sur la machine de GitHub (27 décembre 2026).
  const sansPseudo = { ...VICTOIRE, postes: VICTOIRE.postes!.map((p) => (p.id ? p : { ...p, sansPseudo: true as const })) };
  const dansLePanneau = (ecrits: readonly CardText[], t: string) => ecrits.find((e) => e.text === t && e.anchor !== "middle" && e.x > AFFICHE.largeur - 430)!;
  it("dit en rouge vif, sous les autres, pourquoi un membre sans pseudo public n'a pas de points", async () => {
    const { fonts, ecrits } = polices();
    const alpha = new Map<string, Bilan30Jours>([["id-alpha", { victoires: 0, defaites: 2, gagnes: 0, perdus: -0.22, total: -0.22 }]]);
    const affiche = await preparer(fonts, sansPseudo, alpha);
    const auPanneau = (t: string) => dansLePanneau(ecrits, t);
    const raison = auPanneau(SANS_PSEUDO);
    expect(raison.color).toBe(ALERTE);
    expect(raison.x + FONTS.width(raison.text, raison.font, raison.size)).toBeLessThanOrEqual(AFFICHE.largeur - 36);
    expect(auPanneau("Beta").y).toBeGreaterThan(auPanneau("Alpha").y);
    expect(raison.y).toBeGreaterThan(auPanneau("Beta").y);
    expect(affiche.mots(6)).toMatch(/Beta, [\d,]+ % des terres, pas de pseudo public sur OpenFront/);
  });
  it("dit cette raison même quand personne n'a de pseudo public", async () => {
    const { fonts, ecrits } = polices();
    await preparer(fonts, sansPseudo, new Map());
    expect(dansLePanneau(ecrits, SANS_PSEUDO)).toBeDefined();
  });
  it("ne montre pas de panneau, donc pas cette raison, quand les points n'ont pas été lus à ce passage", async () => {
    const { fonts, ecrits } = polices();
    await preparer(fonts, sansPseudo);
    expect(ecrits.length).toBeGreaterThan(0);
    expect(ecrits.some((e) => e.text === SANS_PSEUDO)).toBe(false);
  });
  it("garde le crédit entier dans la description, même avec de longs noms", () => {
    const long = Array.from({ length: 6 }, (_, i) => ({ name: `${i}`.repeat(40), id: null }));
    const mots = (n: number) => `La carte. ${long.slice(0, n).map((p) => `${p.name}, 12,3 % des terres, +123,45 points gagnés sur 30 jours`).join(" ; ")}`;
    const alt = descriptionDeLAffiche({ ...VICTOIRE, crew: long }, "GAL", { mots }, true);
    expect(alt.length).toBeLessThanOrEqual(1024);
    expect(alt).toMatch(/© OpenFront and Contributors, CC BY-SA 4\.0\.$/);
    expect(alt).toContain("Image animée");
  });
  it("ne dit pas nulle une part minuscule", () => {
    expect(partDite(0.0001)).toBe("moins de 0,1 % des terres");
    expect(partDite(0.259)).toBe("25,9 % des terres");
  });
});

describe("le GIF de la conquête", () => {
  it("montre l'affiche, la partie dans l'ordre, puis l'affiche plus longtemps, en boucle", async () => {
    const { affiche, ecrits } = await afficheCommune();
    ecrits.length = 0;
    const { meta, film } = filmBrut();
    const gif = await affiche.conquete(ouvrirFilmBrut(meta, film, "abc123"), 400);
    const lu = await sharp(gif, { animated: true }).metadata();
    expect(lu).toMatchObject({ format: "gif", pages: 5, loop: 0, width: 400 });
    expect(lu.delay).toEqual([1_500, 5_000, 5_000, 5_000, 5_000]);
    // Le temps écoulé ne dépasse jamais la durée de la partie : elle n'est écrite que sur l'affiche, redessinée une fois à la taille du GIF.
    expect(ecrits.filter((t) => t.text === "12 min")).toHaveLength(1);
    // Chaque pseudo est écrit (contour et texte) dès que le joueur a une terre : Alpha aux trois images, Beta aux deux dernières.
    const fois = (nom: string) => ecrits.filter((t) => t.text === nom).length / 2;
    expect([fois("Alpha"), fois("Beta")]).toEqual([3, 2]);
    // Gamma n'a pas de territoire ; l'équipier et l'adversaire ne sont jamais nommés.
    expect(ecrits.map((t) => t.text).join(" ")).not.toMatch(/Gamma(?!, 1)|c8|c9/);
  });
  it("montre une minute de partie en 1,25 seconde, du début à la fin du film, 25 secondes au plus", () => {
    const dure = (secondes: number, images = 360) => {
      const { montrees, ms } = rythmeDuGif(secondes, images);
      const rangs = [...montrees];
      expect([rangs[0], rangs.at(-1)]).toEqual([0, images - 1]);
      expect(rangs.length).toBeLessThanOrEqual(80);
      return Math.round((rangs.length * ms) / 1000);
    };
    expect([8, 12, 20, 90].map((minutes) => dure(minutes * 60))).toEqual([10, 15, 25, 25]);
    // Une partie très courte reste lisible ; un film d'une image ne plante pas.
    expect(dure(60)).toBe(6);
    expect([...rythmeDuGif(60, 1).montrees]).toEqual([0]);
  });
  it("fait glisser un pseudo avec son territoire, sans saut, et l'enlève quand il n'a plus de terre", () => {
    const { meta, film } = filmBrut();
    const lu = ouvrirFilmBrut(meta, film, "abc123");
    const vue = cadrer(etat(), new Set());
    const zone: Boite = { x: 0, y: AFFICHE.haut, w: AFFICHE.largeur, h: 690 };
    const suivre = suivreLesTerritoires(lu, vue, new Map([[1, { w: 100, h: 30 }]]), zone);
    const terre = (de: number, a: number) => Int32Array.from({ length: L * H }, (_, i) => (i % L >= de && i % L < a && i >= 10 * L && i < 90 * L ? 2 : 0));
    const milieu = (de: number, a: number) => {
      const b = suivre(terre(de, a)).get(1)!;
      return b.x + b.w / 2;
    };
    const depart = milieu(20, 40);
    const suite = [1, 2, 3, 4, 5, 6, 7, 8].map(() => milieu(100, 120));
    const arrivee = depart + 80 / vue.ech;
    expect(suite[0]!).toBeLessThan(depart + 0.5 * (arrivee - depart));
    suite.forEach((x, i) => i > 0 && expect(x).toBeGreaterThan(suite[i - 1]!));
    expect(Math.abs(suite.at(-1)! - arrivee)).toBeLessThan(30);
    expect(suivre(new Int32Array(L * H)).size).toBe(0);
  });
  describe("les pseudos des autres joueurs et la couronne", () => {
    // L'affiche se prépare à part : dessinée dans le même test que le GIF, elle le menait au bout de son délai sur GitHub.
    const { fonts, ecrits } = polices();
    const textes = () => ecrits.map((t) => t.text);
    let affiche: Awaited<ReturnType<typeof preparerAffiche>>;
    beforeAll(async () => {
      affiche = await preparerAffiche({ etat: etat(), victoire: VICTOIRE, siteUrl: "https://les-gaulois.github.io", fonts, root: process.cwd(), gaulois: new Map(), familiers: new Map(), plusUtiles: new Set(["c2"]), autres: new Map([["c9", "[UN] Rival"], ["inconnu", "Fantôme"]]) });
    });
    it("l'affiche n'écrit pas les pseudos des autres, et dit le plus utile dans sa description", () => {
      // La couronne seule : l'image du score, qui suit, dit déjà qu'il est le plus utile (le pilote, 29 décembre 2026).
      expect(textes().join(" ")).not.toMatch(/plus utile/i);
      expect(affiche.mots(9)).toContain(", le plus utile");
      expect(textes()).not.toContain("[UN] Rival");
    });
    it("le GIF écrit les pseudos donnés des autres pendant la partie, et finit sur le plus utile", async () => {
      ecrits.length = 0;
      const { meta, film } = filmBrut();
      const gif = await affiche.conquete(ouvrirFilmBrut(meta, film, "abc123"), 120);
      expect(textes()).toContain("[UN] Rival");
      expect(textes()).not.toContain("Fantôme");
      // La fin du GIF y est : une dernière affiche plus courte, puis le plus utile en grand.
      const { delay, pages } = await sharp(gif, { animated: true }).metadata();
      expect(delay!.slice(4, 6)).toEqual([2_000, 80]);
      expect(pages).toBeGreaterThan(40);
    });
  });
  it("fait exploser une bombe là où des retombées apparaissent, une seule fois, pas pour une case isolée", () => {
    const proprio = new Int32Array(L * H);
    for (let y = 40; y < 50; y++) for (let x = 100; x < 110; x++) proprio[y * L + x] = 9;
    proprio[5] = 1;
    const vues = impacts(new Uint8Array(L * H), proprio, L, 4);
    expect(vues).toHaveLength(1);
    expect(vues[0]).toMatchObject({ x: 420, y: 180 });
    expect(vues[0]!.rayon).toBeCloseTo(Math.sqrt(100 / Math.PI) * 4);
    expect(impacts(Uint8Array.from(proprio, (v) => v & 1), proprio, L, 4)).toEqual([]);
  });
  it("double les images d'un GIF fluide sans changer sa durée", () => {
    for (const minutes of [8, 20, 53]) {
      const [normal, fluide] = [rythmeDuGif(minutes * 60, 360), rythmeDuGif(minutes * 60, 360, true)];
      const dure = (r: typeof normal) => r.montrees.size * r.ms;
      expect(fluide.montrees.size).toBeGreaterThan(normal.montrees.size * 1.5);
      expect(fluide.montrees.size).toBeLessThanOrEqual(130);
      expect(Math.abs(dure(fluide) - dure(normal))).toBeLessThan(1_000);
    }
  });
  it("étend les territoires sur l'eau du bord, jamais sur la terre libre", () => {
    const terrain = Uint8Array.from([TERRE, 0, 0, 0, TERRE]);
    expect([...jusquAuxCotes(Int32Array.from([6, 0, 0, 0, 0]), terrain, 5)]).toEqual([6, 6, 6, 0, 0]);
  });
  it("laisse sa place à l'affiche sans film, avec un film abîmé, trop lourd, ou sans temps", async () => {
    const { affiche } = await afficheCommune();
    const { meta, film } = filmBrut();
    const abime = filmBrut((o) => o.push(1));
    const loin = Date.now() + 60_000;
    const lignes: string[] = [];
    const log = (l: string) => lignes.push(l);
    const bon = () => ouvrirFilmBrut(meta, film, "abc123");
    expect(await gifOuAffiche(affiche, () => null, "abc123", loin, log)).toEqual({ png: affiche.fixe, gif: false });
    expect(await gifOuAffiche(affiche, () => ouvrirFilmBrut(abime.meta, abime.film, "abc123"), "abc123", loin, log)).toEqual({ png: affiche.fixe, gif: false });
    expect(await gifOuAffiche(affiche, () => ouvrirFilmBrut(meta, film, "autre"), "abc123", loin, log)).toEqual({ png: affiche.fixe, gif: false });
    expect(await gifOuAffiche(affiche, bon, "abc123", 0, log)).toEqual({ png: affiche.fixe, gif: false });
    expect(await gifOuAffiche({ fixe: affiche.fixe, conquete: async () => Buffer.alloc(MAX_OCTETS_GIF + 1) }, bon, "abc123", loin, log)).toEqual({ png: affiche.fixe, gif: false });
    await expect(affiche.conquete(bon(), 400, 0)).rejects.toThrow("trop long");
    expect(lignes).toHaveLength(5);
    expect(lignes[1]).toContain("octets en trop");
  });
  it("prend la place de l'affiche quand le film est bon", async () => {
    const { affiche } = await afficheCommune();
    const { meta, film } = filmBrut();
    expect((await gifOuAffiche(affiche, () => ouvrirFilmBrut(meta, film, "abc123"), "abc123", Date.now() + 60_000, () => {})).gif).toBe(true);
  });
});
