import { describe, expect, it } from "vitest";
import { ESTRADE, HAMPE, ligneDuSol, peindreLaHampe, peindreLeFond, peindreLEstrade, peindreLeVivant, placesDuClan, torches, type PinceauDuDecor, type PlanDuDecor } from "../../src/lib/jeu/decor-du-lobby";

/** Un pinceau qui note ce qu'il peint. */
function pinceau(W: number, H: number) {
  const cases: { c: string; x: number; y: number; l: number; h: number }[] = [];
  const images: { x: number; y: number }[] = [];
  const x = {
    fillStyle: "",
    canvas: { width: W, height: H },
    clearRect() {},
    fillRect(a: number, b: number, l: number, h: number) {
      cases.push({ c: this.fillStyle, x: a, y: b, l, h });
    },
    drawImage(_: unknown, a: number, b: number) {
      images.push({ x: a, y: b });
    },
  };
  return { x: x as unknown as PinceauDuDecor, cases, images };
}
/** Un écran de 1 440 points, tel que l'accueil le mesure. */
const ORDINATEUR: PlanDuDecor = { W: 480, H: 280, cx: 209, demi: 80, sol: 212, libre: 139, gauche: 111, droite: 318, nuit: true };
const TELEPHONE: PlanDuDecor = { W: 180, H: 900, cx: 90, demi: 74, sol: 215, libre: 9999, gauche: 0, droite: 180, nuit: false };

describe("le décor de l'accueil du jeu", () => {
  it("dessine l'estrade et la hampe dans leur toile, en couleurs valides", () => {
    for (const [peindre, t] of [[peindreLEstrade, ESTRADE], [peindreLaHampe, HAMPE]] as const) {
      const { x, cases } = pinceau(t.L, t.H);
      peindre(x);
      expect(cases.length).toBeGreaterThan(200);
      for (const c of cases) {
        expect(c.c).toMatch(/^#[0-9a-f]{6}$/);
        expect(c.x >= 0 && c.y >= 0 && c.x + c.l <= t.L && c.y + c.h <= t.H, JSON.stringify(c)).toBe(true);
      }
    }
  });
  it("met deux torches et deux Gaulois quand la place y est", () => {
    expect(torches(ORDINATEUR)).toHaveLength(2);
    expect(placesDuClan(ORDINATEUR)).toHaveLength(2);
  });
  it("retire les Gaulois du clan quand ils toucheraient les quêtes, et sur un téléphone", () => {
    expect(placesDuClan({ ...ORDINATEUR, libre: 190 })).toHaveLength(0);
    expect(placesDuClan(TELEPHONE)).toHaveLength(0);
  });
  it("n'écrase pas les rubans avec une torche", () => {
    expect(torches({ ...ORDINATEUR, droite: 295 })).toHaveLength(1);
  });
  it("garde l'herbe sous l'estrade et dans la toile, de jour comme de nuit", () => {
    for (const plan of [ORDINATEUR, TELEPHONE]) {
      for (let i = 0; i < plan.W; i++) {
        expect(ligneDuSol(plan, i)).toBeGreaterThan(plan.sol - 45);
        expect(ligneDuSol(plan, i)).toBeLessThan(plan.sol);
      }
      const { x, cases } = pinceau(plan.W, plan.H);
      peindreLeFond(x, plan);
      expect(cases.every((c) => /^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(c.c) && Number.isInteger(c.x) && Number.isInteger(c.y))).toBe(true);
    }
  });
  it("ne peint que les Gaulois reçus", () => {
    const seul = pinceau(480, 252);
    peindreLeVivant(seul.x, ORDINATEUR, 2, [{} as HTMLCanvasElement]);
    expect(seul.images).toHaveLength(1);
    const aucun = pinceau(480, 252);
    peindreLeVivant(aucun.x, ORDINATEUR, 2, []);
    expect(aucun.images).toHaveLength(0);
  });
});
