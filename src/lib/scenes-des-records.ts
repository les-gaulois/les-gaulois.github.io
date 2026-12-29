/** Le partage des quatre scènes de « Tout le clan » (page Records) : chaque chiffre du record s'y compte vraiment. */
export const NOMBRE_DE_GAULOIS = 14;
/** Une case de la planche des Gaulois. */
export const COLONNE = 96;
export const RANGEE = 100;

/** La plus petite base d'une pyramide qui porte `n` boucliers. */
export function baseDeLaPyramide(n: number): number {
  let base = 1;
  while ((base * (base + 1)) / 2 < n) base++;
  return base;
}

/** Les `n` boucliers d'une pyramide, de bas en haut : la rangée, la place dans la rangée. La dernière peut être incomplète. */
export function pyramide(n: number): [rangee: number, place: number][] {
  const base = baseDeLaPyramide(n);
  const places: [number, number][] = [];
  for (let r = 0; r < base; r++) for (let k = 0; k < base - r && places.length < n; k++) places.push([r, k]);
  return places;
}

/** Les équipes d'en face en quatre rangées, les plus lointaines d'abord : exactement `n` équipes. */
export function rangeesDesEquipes(n: number): number[] {
  const parts = [25, 21, 17];
  const rangees = parts.map((p) => Math.round((n * p) / 77));
  return [...rangees, n - rangees.reduce((t, x) => t + x, 0)];
}
