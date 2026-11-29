/**
 * Le trait lisse des courbes du marché (29 novembre 2026, demande du pilote : « mieux courbé, comme un joli graphique
 * trading », « moins pixélisé ») : une courbe qui passe par chaque point, sans jamais monter au-dessus du plus haut de deux
 * points voisins ni descendre sous le plus bas (interpolation monotone de Fritsch et Carlson). Une courbe qui dépasserait
 * ses points montrerait un prix jamais payé : celle-ci n'en montre aucun.
 */

/** Un point du trait, déjà à sa place dans le dessin : `x` croît de gauche à droite. */
export type PointDuTrait = readonly [number, number];

const n2 = (v: number): string => (Math.round(v * 100) / 100).toString();

/** Les pentes de chaque point : nulles à un sommet ou un creux, adoucies ailleurs pour que la courbe reste entre ses voisins. */
function pentes(points: readonly PointDuTrait[]): number[] {
  const n = points.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1]![0] - points[i]![0];
    d.push(dx === 0 ? 0 : (points[i + 1]![1] - points[i]![1]) / dx);
  }
  const m: number[] = new Array<number>(n).fill(0);
  m[0] = d[0] ?? 0;
  m[n - 1] = d[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1]! * d[i]! <= 0 ? 0 : (d[i - 1]! + d[i]!) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i]! / d[i]!;
    const b = m[i + 1]! / d[i]!;
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * d[i]!;
      m[i + 1] = t * b * d[i]!;
    }
  }
  return m;
}

/** Le chemin SVG du trait lisse : `M` puis une courbe de Bézier par intervalle. Vide sans point. */
export function cheminLisse(points: readonly PointDuTrait[]): string {
  if (points.length === 0) return "";
  const [x0, y0] = points[0]!;
  if (points.length === 1) return `M${n2(x0)} ${n2(y0)}`;
  const m = pentes(points);
  let chemin = `M${n2(x0)} ${n2(y0)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [xa, ya] = points[i]!;
    const [xb, yb] = points[i + 1]!;
    const h = (xb - xa) / 3;
    chemin += ` C${n2(xa + h)} ${n2(ya + m[i]! * h)} ${n2(xb - h)} ${n2(yb - m[i + 1]! * h)} ${n2(xb)} ${n2(yb)}`;
  }
  return chemin;
}

/** Le chemin de l'aire sous le trait, fermée au bas du dessin (`bas`). Vide sans point. */
export function cheminDeLAire(points: readonly PointDuTrait[], bas: number): string {
  if (points.length === 0) return "";
  const premier = points[0]!;
  const dernier = points[points.length - 1]!;
  return `${cheminLisse(points)} L${n2(dernier[0])} ${n2(bas)} L${n2(premier[0])} ${n2(bas)} Z`;
}

/** Le point le plus proche d'une abscisse, pour le viseur du survol ; `-1` sans point. */
export function plusProche(xs: readonly number[], x: number): number {
  let meilleur = -1;
  let ecart = Infinity;
  xs.forEach((v, i) => {
    const e = Math.abs(v - x);
    if (e < ecart) {
      ecart = e;
      meilleur = i;
    }
  });
  return meilleur;
}
