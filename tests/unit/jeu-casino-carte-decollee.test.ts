import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSEZ_EN_GLISSANT, ASSEZ_EN_LACHANT, ATTENTE_APRES_LE_LACHER, ATTENTE_DE_LA_CARTE, auLacher, carteDecollable, coinQuiRespire, coinTire, decoller } from "../../src/components/village/casino/carte-decollee";
import { CH, CL, COIN_AU_REPOS, MARGE_DU_RABAT, dos, dosDecolle, face, revers } from "../../src/lib/jeu/casino-vingt-et-un";
import { Toile } from "../../src/lib/jeu/casino-toile";

// La carte qu'on décolle (maquette validée par le pilote le 28 novembre 2026, au vingt-et-un et au poker du barde) : la carte
// que le serveur a déjà tirée attend face cachée, on glisse son coin vers le haut pour la découvrir, un clic ou une touche la
// retourne, et sans geste elle se retourne seule. Rien ne doit montrer sa valeur avant qu'on la découvre, le jeu ne doit
// jamais rester bloqué, et sans animation la carte se retourne comme avant.

const M = MARGE_DU_RABAT;
const REPOS = { x: COIN_AU_REPOS.x, y: COIN_AU_REPOS.y };
const LES_52 = Array.from({ length: 52 }, (_, k) => face({ r: k % 13, e: Math.floor(k / 13) }));
const point = (t: Toile, x: number, y: number): string => {
  const i = (y * t.w + x) * 4;
  return `${t.d[i]},${t.d[i + 1]},${t.d[i + 2]},${t.d[i + 3]}`;
};
const empreinte = (t: Toile): string => {
  let h = 2166136261;
  for (const v of t.d) h = Math.imul(h ^ v, 16777619) >>> 0;
  return h.toString(16);
};
/** Les points de la carte où la face se voit sous le dos décollé : le dos n'y est pas plein. */
function pointsVus(coin: { x: number; y: number }): [number, number][] {
  const { toile } = dosDecolle(coin);
  const vus: [number, number][] = [];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CL; x++) if (toile.a(x + M, y + M) < 255) vus.push([x, y]);
  return vus;
}
/** Combien de cartes différentes ces points laissent distinguer, parmi les 52. */
const cartesDistinctes = (vus: readonly [number, number][]): number => new Set(LES_52.map((f) => vus.map(([x, y]) => point(f, x, y)).join("|"))).size;

describe("le dos qu'on décolle (dosDecolle)", () => {
  it("à plat, c'est le dos entier : rien n'est découvert", () => {
    const { toile, devoile } = dosDecolle({ x: CL, y: CH });
    expect(devoile).toBe(0);
    expect([toile.w, toile.h]).toEqual([CL + 2 * M, CH + 2 * M]);
    const d = dos();
    for (let y = 0; y < CH; y++) for (let x = 0; x < CL; x++) expect(toile.a(x + M, y + M)).toBe(d.a(x, y));
    expect(cartesDistinctes(pointsVus({ x: CL, y: CH }))).toBe(1);
  });

  it("au repos et quand son coin respire, la carte ne montre rien qui la distingue des 51 autres", () => {
    for (let k = 0; k <= 100; k++) {
      const brut = coinQuiRespire(k / 100);
      // l'écran peint le coin au demi-point près
      for (const coin of [brut, { x: Math.round(brut.x * 2) / 2, y: Math.round(brut.y * 2) / 2 }]) {
        expect(cartesDistinctes(pointsVus(coin)), `coin ${coin.x}, ${coin.y}`).toBe(1);
        expect(dosDecolle(coin).devoile).toBeLessThan(0.02);
      }
    }
    // le coin se lève bien : la carte invite au geste
    expect(pointsVus(REPOS).length).toBeGreaterThan(0);
  });

  it("tiré vers le haut, le dos découvre la face petit à petit, jusqu'à ce qu'elle se montre seule", () => {
    let avant = 0;
    let distinguee = false;
    for (let py = 0; py >= -300; py -= 6) {
      const coin = coinTire(REPOS, 0, py, 2);
      const { devoile } = dosDecolle(coin);
      // (à un centième près : quand le coin touche le bord, le pli tourne un peu)
      expect(devoile).toBeGreaterThan(avant - 0.01);
      avant = Math.max(avant, devoile);
      if (devoile > 0.2 && devoile < ASSEZ_EN_GLISSANT) distinguee ||= cartesDistinctes(pointsVus(coin)) > 1;
    }
    // le geste montre vraiment la carte avant la fin, et il va toujours assez loin pour la retourner
    expect(distinguee).toBe(true);
    expect(avant).toBeGreaterThanOrEqual(ASSEZ_EN_GLISSANT);
  });

  it("n'est qu'un dessin : il ne touche ni au dos ni au revers, et le même coin donne le même dos", () => {
    const avant = [empreinte(dos()), empreinte(revers())];
    const a = dosDecolle({ x: 20, y: 30 });
    const b = dosDecolle({ x: 20, y: 30 });
    expect(empreinte(a.toile)).toBe(empreinte(b.toile));
    expect(a.devoile).toBe(b.devoile);
    expect([empreinte(dos()), empreinte(revers())]).toEqual(avant);
  });
});

describe("le geste (carte-decollee.ts)", () => {
  it("le coin suit le doigt vers le haut, en biais, sans descendre sous son repos ni sortir de la carte", () => {
    expect(coinTire(REPOS, 0, 0, 2)).toEqual(REPOS);
    expect(coinTire(REPOS, 30, 40, 2)).toEqual(REPOS);
    const haut = coinTire(REPOS, 0, -40, 2);
    expect(haut.y).toBe(REPOS.y - 20);
    expect(haut.x).toBeLessThan(REPOS.x);
    const loin = coinTire(REPOS, -5000, -5000, 2);
    expect(loin).toEqual({ x: -6, y: -6 });
  });

  it("lâchée : un toucher attend son clic, un dos assez soulevé s'envole, sinon la carte retombe", () => {
    expect(auLacher(0.9, false)).toBe("toucher");
    expect(auLacher(ASSEZ_EN_LACHANT, true)).toBe("montree");
    expect(auLacher(ASSEZ_EN_LACHANT - 0.01, true)).toBe("retombe");
    expect(ASSEZ_EN_LACHANT).toBeLessThan(ASSEZ_EN_GLISSANT);
  });
});

describe("animations réduites", () => {
  const avant = { document: (globalThis as { document?: unknown }).document, window: (globalThis as { window?: unknown }).window };
  afterEach(() => {
    (globalThis as { document?: unknown }).document = avant.document;
    (globalThis as { window?: unknown }).window = avant.window;
  });
  const page = (pause: boolean, reduire: boolean): void => {
    (globalThis as { document?: unknown }).document = { documentElement: { classList: { contains: (c: string) => c === "fx-off" && pause } } };
    (globalThis as { window?: unknown }).window = { matchMedia: () => ({ matches: reduire }) };
  };

  it("la carte se décolle seulement quand les animations sont permises", () => {
    page(false, false);
    expect(carteDecollable()).toBe(true);
    page(false, true);
    expect(carteDecollable()).toBe(false);
    page(true, false);
    expect(carteDecollable()).toBe(false);
  });

  it("sans navigateur, elle se retourne comme avant", () => {
    (globalThis as { document?: unknown }).document = undefined;
    expect(carteDecollable()).toBe(false);
  });
});

/* --- `decoller` dans une page d'essai : de quoi poser le dos, la face, et écouter le doigt --- */

type Ecouteur = (e: unknown) => void;
const journal: string[] = [];
function fausseToile(nom: string) {
  return {
    nom,
    width: 0,
    height: 0,
    className: "",
    style: {} as Record<string, string>,
    setAttribute: () => undefined,
    getContext: () => ({ putImageData: () => journal.push(`${nom} peint`) }),
    remove: () => journal.push(`${nom} retiré`),
  };
}
function fausseCarte() {
  const ecoutes = new Map<string, Ecouteur[]>();
  return {
    append: (e: { nom?: string }) => journal.push(`${e.nom ?? "?"} posé`),
    getBoundingClientRect: () => ({ width: 90, height: 128 }),
    setPointerCapture: () => undefined,
    addEventListener: (n: string, f: Ecouteur) => ecoutes.set(n, [...(ecoutes.get(n) ?? []), f]),
    removeEventListener: (n: string, f: Ecouteur) => ecoutes.set(n, (ecoutes.get(n) ?? []).filter((g) => g !== f)),
    lance(n: string, e: Record<string, unknown> = {}): void {
      for (const f of ecoutes.get(n) ?? []) f({ pointerType: "mouse", pointerId: 1, button: 0, clientX: 0, clientY: 0, timeStamp: 0, detail: 1, ...e });
    },
  };
}

describe("decoller", () => {
  const g = globalThis as Record<string, unknown>;
  const avant = { document: g["document"], window: g["window"], ImageData: g["ImageData"], raf: g["requestAnimationFrame"] };
  beforeEach(() => {
    vi.useFakeTimers();
    journal.length = 0;
    g["document"] = { createElement: () => fausseToile("dos") };
    g["window"] = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (n: number) => clearTimeout(n) };
    g["ImageData"] = class {
      constructor(
        readonly data: Uint8ClampedArray,
        readonly width: number,
        readonly height: number,
      ) {}
    };
    // la boucle d'animation ne tourne pas ici : le coin reste où le geste l'a mis
    g["requestAnimationFrame"] = () => 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.assign(g, avant);
  });
  const carte = (delai: number | null) => {
    const prise = fausseCarte();
    const d = decoller({ boite: fausseCarte() as never, toile: fausseToile("face") as never, face: LES_52[0]!, prise: prise as never, delai });
    let vue = false;
    void d.vue.then(() => (vue = true));
    return { d, prise, vue: () => vue };
  };
  // Le retournement d'un coup : la carte se couche (105 ms) puis se relève (175 ms).
  const RETOURNEMENT = 105 + 175;

  it("pose le dos avant de peindre la face dessous : rien ne paraît avant le geste", () => {
    carte(ATTENTE_DE_LA_CARTE);
    expect(journal.indexOf("dos posé")).toBeGreaterThanOrEqual(0);
    expect(journal.indexOf("dos posé")).toBeLessThan(journal.indexOf("face peint"));
    expect(journal).not.toContain("dos retiré");
  });

  it("sans geste, la carte se retourne seule au bout de six secondes, pas avant", async () => {
    const c = carte(ATTENTE_DE_LA_CARTE);
    expect(ATTENTE_DE_LA_CARTE).toBe(6000);
    await vi.advanceTimersByTimeAsync(ATTENTE_DE_LA_CARTE - 1);
    expect(c.vue()).toBe(false);
    await vi.advanceTimersByTimeAsync(1 + RETOURNEMENT);
    expect(c.vue()).toBe(true);
    expect(journal).toContain("dos retiré");
  });

  it("tenue au doigt, elle attend ; lâchée, elle se retourne seule un peu plus tôt, même sans le clic attendu", async () => {
    const c = carte(ATTENTE_DE_LA_CARTE);
    c.prise.lance("pointerdown");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(c.vue()).toBe(false);
    c.prise.lance("pointerup");
    await vi.advanceTimersByTimeAsync(ATTENTE_APRES_LE_LACHER - 1);
    expect(c.vue()).toBe(false);
    await vi.advanceTimersByTimeAsync(1 + RETOURNEMENT);
    expect(c.vue()).toBe(true);
  });

  it("glissée un peu puis lâchée, elle retombe et attend encore, puis se retourne seule", async () => {
    const c = carte(ATTENTE_DE_LA_CARTE);
    c.prise.lance("pointerdown", { clientX: 80, clientY: 120 });
    c.prise.lance("pointermove", { clientX: 78, clientY: 100 });
    c.prise.lance("pointerup");
    // le clic qui suit un glissé ne retourne rien
    c.prise.lance("click");
    await vi.advanceTimersByTimeAsync(RETOURNEMENT);
    expect(c.vue()).toBe(false);
    await vi.advanceTimersByTimeAsync(ATTENTE_APRES_LE_LACHER + RETOURNEMENT);
    expect(c.vue()).toBe(true);
  });

  it("un clic, Entrée ou Espace la retourne d'un coup", async () => {
    const a = carte(ATTENTE_DE_LA_CARTE);
    a.prise.lance("click", { detail: 0 });
    await vi.advanceTimersByTimeAsync(RETOURNEMENT);
    expect(a.vue()).toBe(true);
    const b = carte(ATTENTE_DE_LA_CARTE);
    b.prise.lance("pointerdown");
    b.prise.lance("pointerup");
    b.prise.lance("click");
    await vi.advanceTimersByTimeAsync(RETOURNEMENT);
    expect(b.vue()).toBe(true);
  });

  it("sans délai (le poker tient le sien), elle attend « Tout retourner » ; un jeu quitté la pose aussitôt", async () => {
    const a = carte(null);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(a.vue()).toBe(false);
    a.d.retourner();
    await vi.advanceTimersByTimeAsync(RETOURNEMENT);
    expect(a.vue()).toBe(true);
    const b = carte(ATTENTE_DE_LA_CARTE);
    b.d.arreter();
    await vi.advanceTimersByTimeAsync(0);
    expect(b.vue()).toBe(true);
  });
});
