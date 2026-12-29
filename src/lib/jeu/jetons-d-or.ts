/**
 * Les jetons des paris (29 décembre 2026, demande du pilote : « des jetons de poker en or statères ») : le statère du village
 * serti dans une tranche d'or à huit émaux. La couleur de l'émail et la hauteur de la pile disent la valeur, écrite à côté.
 */
import { casesDuStatere } from "../../../supabase/functions/code-discord/statere";
import { grandeIcone } from "./icones";
import { Planche, R, melange } from "./planche";

/** Le diamètre du jeton, et la hauteur de la planche, la même pour toutes les piles. */
export const LARGEUR_DU_JETON = 34;
const ETAGES_AU_PLUS = 5;
const ETAGE = 2;
export const HAUTEUR_DU_JETON = LARGEUR_DU_JETON + ETAGES_AU_PLUS * ETAGE;

const OR = ["#5a2f06", "#8f5a0c", "#c98a16", "#efb52a", "#ffd65a", "#fff3b8"] as const;
const ENCRE = "#1c0f04";
const TONS: Readonly<Record<number, readonly [string, number]>> = {
  0: ["#7a4a22", 1],
  10: ["#2f6bff", 1],
  50: ["#1f9d54", 2],
  100: ["#d8263c", 3],
  250: ["#8b3dff", 3],
  500: ["#ff7a1c", 4],
  1000: ["#15183a", 5],
};

/** L'or, plus clair là où la lumière tombe (en haut à gauche), en aplats francs. */
const or = (clarte: number): string => OR[Math.round(Math.max(0, Math.min(5, clarte * 5)))]!;

export function jetonDOr(valeur: number): Planche {
  const g = new Planche(LARGEUR_DU_JETON, HAUTEUR_DU_JETON);
  const [email, etages] = TONS[valeur] ?? TONS[10]!;
  const c = LARGEUR_DU_JETON / 2;
  const rayon = c - 0.5;
  const haut = (ETAGES_AU_PLUS - etages) * ETAGE;
  const disque = (dy: number, peindre: (r: number, a: number, x: number) => string): void => {
    for (let y = 0; y < LARGEUR_DU_JETON; y++)
      for (let x = 0; x < LARGEUR_DU_JETON; x++) {
        const [X, Y] = [x + 0.5 - c, y + 0.5 - c];
        const r = Math.hypot(X, Y) / rayon;
        if (r <= 1) R(g, x, y + dy, 1, 1, peindre(r, Math.atan2(Y, X), x));
      }
  };
  const secteur = (a: number): number => ((a / (Math.PI / 4) + 8.5) % 1 + 1) % 1;
  const emaille = (a: number): boolean => secteur(a) > 0.28 && secteur(a) < 0.72;
  // La pile, du bas vers le haut : la tranche de chaque jeton, un joint d'encre entre deux.
  for (let k = etages; k > 0; k--) {
    disque(haut + k * ETAGE, () => ENCRE);
    disque(haut + k * ETAGE - 1, (_r, a, x) => (emaille(a) ? melange(email, "#000000", 0.3) : or(0.72 - (x / LARGEUR_DU_JETON) * 0.45)));
  }
  disque(haut, (r, a) => {
    const lum = Math.cos(a + 2.36);
    if (r > 0.96) return ENCRE;
    if (r > 0.9) return or(0.66 + lum * 0.4);
    if (r > 0.74) {
      if (!emaille(a)) return or(0.56 + lum * 0.24);
      const s = secteur(a);
      if (s < 0.33 || s > 0.67) return OR[1];
      return lum > 0.35 && r > 0.84 ? melange(email, "#ffffff", 0.45) : melange(email, "#000000", lum < -0.4 ? 0.25 : 0);
    }
    // Le grènetis : des perles d'or sur un filet sombre.
    if (r > 0.67) return Math.floor(((a + Math.PI) / (Math.PI * 2)) * 36) % 2 ? OR[5] : OR[1];
    return or(0.34 - lum * 0.22);
  });
  const o = (LARGEUR_DU_JETON - 24) / 2;
  if (valeur === 0) g.drawImage(grandeIcone("victoire"), o + 2, haut + o + 2, 20, 20);
  else casesDuStatere(24).forEach((k, i) => k && R(g, o + (i % 24), haut + o + Math.floor(i / 24), 1, 1, k));
  return g;
}
