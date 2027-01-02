/**
 * Ramener une image à peu de couleurs, pour la palette d'un GIF : les paysages (`scripts/fabriquer-paysages-discord.ts`) et la
 * photo d'un nouveau venu (`gens.ts`). Aucun import.
 */
/** Ramène une image à `max` couleurs : boîtes coupées en deux, puis chaque couleur au plus près, quatre passes. */
export function reduire(rvb: Uint8Array, max: number): { couleurs: number[]; points: Uint8Array } {
  const combien = new Map<number, number>();
  for (let i = 0; i < rvb.length; i += 3) {
    const c = (rvb[i]! << 16) | (rvb[i + 1]! << 8) | rvb[i + 2]!;
    combien.set(c, (combien.get(c) ?? 0) + 1);
  }
  // Une couleur rare mais vive (un fanion, un feu) compte plus que son étendue.
  const toutes = [...combien].map(([c, n]) => ({ c, v: [c >> 16, (c >> 8) & 255, c & 255] as const, n: Math.sqrt(n) }));
  type Boite = typeof toutes;
  const etendue = (b: Boite): { axe: number; de: number } => {
    let mieux = { axe: 0, de: 0 };
    for (let k = 0; k < 3; k++) {
      let [bas, haut] = [255, 0];
      for (const q of b) [bas, haut] = [Math.min(bas, q.v[k]!), Math.max(haut, q.v[k]!)];
      if (haut - bas > mieux.de) mieux = { axe: k, de: haut - bas };
    }
    return mieux;
  };
  let boites: Boite[] = [toutes];
  while (boites.length < max) {
    const rang = boites.map((b, i) => ({ i, ...etendue(b), poids: b.reduce((s, q) => s + q.n, 0) })).filter((b) => b.de > 0).sort((x, y) => y.de * Math.sqrt(y.poids) - x.de * Math.sqrt(x.poids))[0];
    if (!rang) break;
    const b = boites[rang.i]!.slice().sort((x, y) => x.v[rang.axe]! - y.v[rang.axe]!);
    let [cumul, coupe] = [0, 1];
    for (let i = 0; i < b.length - 1; i++) {
      cumul += b[i]!.n;
      if (cumul >= rang.poids / 2) {
        coupe = i + 1;
        break;
      }
      coupe = i + 1;
    }
    boites = [...boites.slice(0, rang.i), b.slice(0, coupe), b.slice(coupe), ...boites.slice(rang.i + 1)];
  }
  const moyenne = (b: Boite): number[] => {
    const t = b.reduce((s, q) => s + q.n, 0) || 1;
    return [0, 1, 2].map((k) => b.reduce((s, q) => s + q.v[k]! * q.n, 0) / t);
  };
  let centres = boites.map(moyenne);
  const proche = (v: readonly number[]): number => {
    let [m, d] = [0, Infinity];
    centres.forEach((c, i) => {
      const e = 2 * (c[0]! - v[0]!) ** 2 + 4 * (c[1]! - v[1]!) ** 2 + 3 * (c[2]! - v[2]!) ** 2;
      if (e < d) [m, d] = [i, e];
    });
    return m;
  };
  for (let passe = 0; passe < 4; passe++) {
    const paquets: Boite[] = centres.map(() => []);
    for (const q of toutes) paquets[proche(q.v)]!.push(q);
    centres = paquets.map((p, i) => (p.length ? moyenne(p) : centres[i]!));
  }
  const numero = new Map(toutes.map((q) => [q.c, proche(q.v)]));
  const points = new Uint8Array(rvb.length / 3);
  for (let i = 0; i < points.length; i++) points[i] = numero.get((rvb[i * 3]! << 16) | (rvb[i * 3 + 1]! << 8) | rvb[i * 3 + 2]!)!;
  return { couleurs: centres.map((c) => (Math.round(c[0]!) << 16) | (Math.round(c[1]!) << 8) | Math.round(c[2]!)), points };
}
