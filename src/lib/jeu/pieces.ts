/**
 * Les pièces du kit en pixels de « Mon Gaulois » : les cadres en neuf parts (panneau, infobulle, tube des barres), les pleins
 * des barres, les boutons à trois états (repos, survol, enfoncé), les rubans, les étiquettes et le compteur des points. Ce
 * sont les dessins de la maquette validée par le pilote (planche de Claude Fable 5.2, 19-21 novembre 2026), recopiés tels
 * quels ; depuis le 30 novembre 2026, boutons, rubans et étiquettes sont en « Bronze et émail » (maquette « Habiller le jeu »,
 * choisie par le pilote parmi cinq matières : « 1 partout »). Un cadre en neuf parts s'étire par ses bords droits seulement : ses coins restent nets à toute taille (`.jeu-n9`,
 * 16-jeu.css, `border-image`). Jamais de dégradé ni de bordure de site à la place : c'est la demande du pilote (« pas des
 * trucs Paint »). Voir « Le kit du jeu » dans docs/DESIGN.md.
 */
import { ecrire, ecrireFrappe, nombreEcrit } from "./ecriture";
import { BRONZE, EMAUX, PAL, TONS_DES_ETIQUETTES, type Email, type JetonsDesPieces, type TonDEtiquette } from "./palette";
import { Planche, R, ell, grille, lireCouleur, melange, poly, rr } from "./planche";

/**
 * Le nom d'une pièce en neuf parts et ses quatre bords (haut, droite, bas, gauche), en cases : ce que la feuille de style
 * passe à `border-image-slice`. `theme` : la pièce change avec le thème du site.
 */
export interface PieceEnNeufParts {
  nom: string;
  bords: readonly [number, number, number, number];
  theme: boolean;
  dessin: (j: JetonsDesPieces) => Planche;
}

/** Le panneau des écrans : contour, biseau, double filet gravé, quatre losanges d'or. */
function panneau(j: JetonsDesPieces): Planche {
  const c = new Planche(32, 34);
  rr(c, 1, 3, 30, 31, 4, j.ombre);
  rr(c, 0, 0, 32, 32, 4, j.trait);
  rr(c, 2, 2, 28, 28, 2, j.ombrePiece);
  rr(c, 2, 2, 27, 27, 2, j.lumiere);
  rr(c, 3, 3, 26, 26, 1, j.face);
  R(c, 7, 7, 18, 1, j.creux);
  R(c, 7, 24, 18, 1, j.creux);
  R(c, 7, 7, 1, 18, j.creux);
  R(c, 24, 7, 1, 18, j.creux);
  R(c, 8, 25, 17, 1, j.lumiere);
  R(c, 25, 8, 1, 17, j.lumiere);
  const losange = grille(["..k..", ".kyk.", "kyYOk", ".kOk.", "..k.."], { k: j.trait, y: PAL.y, Y: PAL.Y, O: PAL.O });
  for (const [x, y] of [[5, 5], [22, 5], [5, 22], [22, 22]] as const) c.drawImage(losange, x, y);
  return c;
}

/** L'infobulle : un cartouche crème. */
function bulle(j: JetonsDesPieces): Planche {
  const c = new Planche(12, 14);
  rr(c, 1, 3, 10, 11, 2, j.ombre);
  rr(c, 0, 0, 12, 12, 2, PAL.k);
  rr(c, 1, 1, 10, 10, 1, "#d9cfae");
  rr(c, 1, 1, 10, 9, 1, "#fff7dc");
  return c;
}

/** Le tube des barres et des capsules : toujours sombre, le chiffre s'y lit en crème. */
function tube(): Planche {
  const c = new Planche(9, 13);
  rr(c, 0, 0, 9, 13, 2, PAL.k);
  rr(c, 1, 1, 7, 11, 1, "#101a4a");
  R(c, 2, 1, 5, 1, "#0a1136");
  R(c, 2, 11, 5, 1, "#1b2a6e");
  return c;
}

/** Le plein d'une barre : reflet en haut, ombre en bas, bout clair. */
function plein([a, b, d, e]: readonly [string, string, string, string]): Planche {
  const c = new Planche(4, 9);
  R(c, 0, 0, 4, 9, b);
  R(c, 0, 0, 4, 1, a);
  R(c, 0, 2, 3, 1, a);
  R(c, 0, 7, 4, 1, d);
  R(c, 0, 8, 4, 1, e);
  R(c, 3, 1, 1, 7, a);
  R(c, 0, 1, 1, 7, d);
  return c;
}

/** L'émail survolé : un peu plus clair, le reflet et le creux gardés. */
export const emailSurvole = (e: Email): Email => ({ ...e, co: melange(e.co, "#ffffff", 0.14) });

/** Le bas de l'émail, entre sa couleur et son creux. */
const basDeLEmail = (e: Email): string => melange(e.co, e.de, 0.45);

/**
 * Toutes les couleurs qu'un émail pose sur une pièce, survol compris, dans un ordre fixe : deux émaux se répondent couleur
 * pour couleur (le casino reteint ainsi le bleu et le rouge du kit en bordeaux, `casino-pieces.ts`).
 */
export function couleursDeLEmail(e: Email): readonly string[] {
  const s = emailSurvole(e);
  return [e.hi, e.co, e.de, basDeLEmail(e), s.co, basDeLEmail(s)];
}

/** Le rivet des bouts d'un bouton : un bouton de bronze bombé, sur 5 cases (posé par la feuille, `.jeu-btn::before`). */
export function rivet(): Planche {
  return grille([".kkk.", "kYyOk", "kyOok", "kOook", ".kkk."], { k: PAL.k, Y: BRONZE.eclat, y: BRONZE.li, O: BRONZE.co, o: BRONZE.sb });
}

/**
 * La plaque émaillée : un cadre de bronze en biseau, son creux, l'émail coulé dedans avec son reflet. `bout` : la largeur
 * du bronze à chaque bout (2 pour une plaque simple, 7 quand les rivets s'y posent).
 */
function plaqueEmaillee(c: Planche, x: number, y: number, w: number, h: number, e: Email, bout: number, reflet: number): void {
  rr(c, x, y, w, h, 3, PAL.k);
  rr(c, x + 1, y + 1, w - 2, h - 2, 2, BRONZE.co);
  R(c, x + 3, y + 1, w - 6, 1, BRONZE.li);
  R(c, x + 1, y + 3, 1, h - 6, BRONZE.li);
  R(c, x + 3, y + h - 2, w - 6, 1, BRONZE.sb);
  R(c, x + w - 2, y + 3, 1, h - 6, BRONZE.sb);
  const fx = x + bout;
  const fw = w - 2 * bout;
  rr(c, fx, y + 2, fw, h - 4, 1, BRONZE.de);
  rr(c, fx + 1, y + 3, fw - 2, h - 6, 1, e.co);
  R(c, fx + 1, y + 3, fw - 2, 1, e.de);
  R(c, fx + 2, y + 4, reflet, 1, e.hi);
  R(c, fx + 2, y + 4, 1, 2, e.hi);
  R(c, fx + 2, y + h - 4, fw - 4, 1, basDeLEmail(e));
  if (bout >= 7)
    for (const dx of [3, w - 4]) {
      R(c, x + dx, y + 3, 1, 1, BRONZE.sb);
      R(c, x + dx, y + h - 4, 1, 1, BRONZE.sb);
    }
}

/**
 * Un bouton : la plaque émaillée, sa tranche de bronze, son ombre ; enfoncé, la face descend sur sa tranche. `rivets` : le
 * bouton à mots (28 × 23, bouts de bronze où la feuille pose les rivets) ; sinon la plaque simple (20 × 20) des boutons à
 * icône seule et des tuiles du hall, qui garde leur largeur d'avant. Les deux s'étirent par leur milieu, uni.
 */
function bouton(e: Email, etat: "repos" | "survol" | "enfonce", j: JetonsDesPieces, rivets: boolean): Planche {
  const w = rivets ? 28 : 20;
  const hf = rivets ? 18 : 15;
  const tranche = 3;
  const c = new Planche(w, hf + tranche + 2);
  const dy = etat === "enfonce" ? tranche - 1 : 0;
  if (etat !== "enfonce") rr(c, 1, tranche + 2, w - 1, hf, 3, j.ombre);
  rr(c, 0, tranche, w, hf, 3, PAL.k);
  rr(c, 1, tranche + 1, w - 2, hf - 2, 2, BRONZE.de);
  R(c, 3, tranche + hf - 2, w - 6, 1, BRONZE.socle);
  plaqueEmaillee(c, 0, dy, w, hf, etat === "survol" ? emailSurvole(e) : e, rivets ? 7 : 2, rivets ? 3 : 4);
  return c;
}

/** Les émaux des quatre teintes de bouton. */
const BOUTONS = { or: EMAUX.or, bleu: EMAUX.bleu, clair: EMAUX.clair, rouge: EMAUX.rouge } as const;

/**
 * Un ruban : la plaque de bronze à pointes, un rivet dans chaque pointe, l'émail dans son creux. Sur 21 cases de haut (une
 * lettre frappée de 10 cases et son ombre) ; il s'étire par son milieu, uni, entre deux bouts de 16 cases.
 */
export function ruban(e: Email): Planche {
  const w = 40;
  const h = 21;
  const mid = 10;
  const c = new Planche(w, h);
  const contour = (d: number): [number, number][] => [[d, mid], [10 + d * 0.4, d], [w - 11 - d * 0.4, d], [w - 1 - d, mid], [w - 11 - d * 0.4, h - 1 - d], [10 + d * 0.4, h - 1 - d]];
  poly(c, contour(0), PAL.k);
  poly(c, contour(1.4), BRONZE.co);
  // Le biseau du bronze : la lumière contre l'encre du haut, l'ombre contre celle du bas.
  const avant = c.copie();
  const [kr, kv, kb] = lireCouleur(PAL.k);
  const encre = (x: number, y: number): boolean => {
    const k = avant.couleur(x, y);
    return !k || (k[0] === kr && k[1] === kv && k[2] === kb);
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = avant.couleur(x, y);
      if (!k || encre(x, y)) continue;
      if (encre(x, y - 1) || encre(x - 1, y)) R(c, x, y, 1, 1, BRONZE.li);
      else if (encre(x, y + 1) || encre(x + 1, y)) R(c, x, y, 1, 1, BRONZE.sb);
    }
  rr(c, 13, 2, w - 26, h - 4, 1, BRONZE.de);
  rr(c, 14, 3, w - 28, h - 6, 1, e.co);
  R(c, 14, 3, w - 28, 1, e.de);
  R(c, 15, 4, 4, 1, e.hi);
  R(c, 15, 4, 1, 3, e.hi);
  R(c, 15, h - 5, w - 30, 1, basDeLEmail(e));
  c.drawImage(rivet(), 3, mid - 2);
  c.drawImage(rivet(), w - 8, mid - 2);
  return c;
}

/**
 * Toutes les pièces en neuf parts du kit. La feuille de style les nomme `--jeu-s-<nom>` ; celles qui changent avec le thème
 * ont le même nom redéfini sous `:root[data-mode="sombre"]`. `src/pages/village/kit.css.ts` les écrit à la construction.
 */
/** Les bords des boutons, des plaques et des rubans : ceux que 16-jeu.css passe à `border-image-slice`. */
export const BORDS_DU_BOUTON = [4, 10, 9, 10] as const;
export const BORDS_DE_LA_PLAQUE = [4, 5, 9, 5] as const;
export const BORDS_DU_RUBAN = [0, 16, 0, 16] as const;

export const PIECES_EN_NEUF_PARTS: readonly PieceEnNeufParts[] = [
  { nom: "panneau", bords: [12, 12, 14, 12], theme: true, dessin: panneau },
  // Le même cadre autour d'un fond de page : les écrans du jeu, où les parties d'avant gardent leurs couleurs.
  { nom: "ecran", bords: [12, 12, 14, 12], theme: true, dessin: (j) => panneau({ ...j, face: j.page }) },
  { nom: "bulle", bords: [4, 4, 6, 4], theme: true, dessin: bulle },
  { nom: "tube", bords: [3, 3, 3, 3], theme: false, dessin: tube },
  { nom: "plein-or", bords: [3, 1, 2, 1], theme: false, dessin: () => plein(["#fff2a8", "#ffc61a", "#d9981b", "#9c6a0c"]) },
  { nom: "plein-bleu", bords: [3, 1, 2, 1], theme: false, dessin: () => plein(["#b9d4ff", "#3f7dff", "#1a52d9", "#0b3398"]) },
  { nom: "plein-vert", bords: [3, 1, 2, 1], theme: false, dessin: () => plein(["#c9fbcf", "#3fce6a", "#1f9a4b", "#0f6a30"]) },
  { nom: "plein-violet", bords: [3, 1, 2, 1], theme: false, dessin: () => plein(["#e2d6ff", "#8b5cf6", "#6a3fe0", "#3f1fa8"]) },
  ...(["or", "bleu", "clair", "rouge"] as const).flatMap((teinte) =>
    (["repos", "survol", "enfonce"] as const).flatMap((etat) => [
      { nom: `btn-${teinte}-${etat}`, bords: BORDS_DU_BOUTON, theme: true, dessin: (j: JetonsDesPieces) => bouton(BOUTONS[teinte], etat, j, true) },
      { nom: `plaque-${teinte}-${etat}`, bords: BORDS_DE_LA_PLAQUE, theme: true, dessin: (j: JetonsDesPieces) => bouton(BOUTONS[teinte], etat, j, false) },
    ]),
  ),
  { nom: "ruban", bords: BORDS_DU_RUBAN, theme: false, dessin: () => ruban(EMAUX.rouge) },
  { nom: "ruban-bleu", bords: BORDS_DU_RUBAN, theme: false, dessin: () => ruban(EMAUX.bleu) },
];

/** Les images simples (pas en neuf parts) du kit : la pointe de l'infobulle, les crans des barres. */
export const IMAGES_DU_KIT: Readonly<Record<string, () => Planche>> = {
  pointe: () => grille(["kwwwwwk", ".kwwwk.", "..kwk..", "...k..."], { k: PAL.k, w: "#fff7dc" }),
  rivet,
  crans: () => {
    const c = new Planche(10, 9);
    R(c, 9, 0, 1, 9, "rgba(4,7,22,.3)");
    return c;
  },
};

/** La hauteur d'une étiquette, ombre portée comprise. */
export const HAUTEUR_D_ETIQUETTE = 19;

/**
 * Une étiquette : un mot ou un nombre dans une pastille d'émail (« NOUVEAU », « 3 », « +90 »). Écrite en frappée depuis le
 * 30 novembre 2026 (les petites capitales y restaient) : 17 cases de plaque et 2 d'ombre portée.
 */
export function etiquette(texte: string, ton: TonDEtiquette): Planche {
  const { email, encre } = TONS_DES_ETIQUETTES[ton];
  const mot = ecrireFrappe(texte, encre, ton === "or" ? "plat" : "ombre", undefined, email.co);
  const w = Math.max(17, mot.width + 12);
  const h = HAUTEUR_D_ETIQUETTE - 2;
  const c = new Planche(w, HAUTEUR_D_ETIQUETTE);
  rr(c, 0, 2, w, h, 3, "rgba(10,18,48,.3)");
  plaqueEmaillee(c, 0, 0, w, h, email, 2, Math.max(2, Math.floor((w - 8) / 3)));
  c.drawImage(mot, Math.floor((w - mot.width) / 2), 4);
  return c;
}

/** Le compteur des points : un rouleau par chiffre, sans maximum, donc sans barre. */
export function compteur(n: number): Planche {
  const t = nombreEcrit(n);
  let w = -1;
  for (const ch of t) w += ch === " " ? 3 : 10;
  const c = new Planche(Math.max(1, w), 13);
  let x = 0;
  for (const ch of t) {
    if (ch === " ") {
      x += 3;
      continue;
    }
    rr(c, x, 0, 9, 13, 2, PAL.k);
    rr(c, x + 1, 1, 7, 11, 1, "#16235e");
    R(c, x + 2, 1, 5, 2, "#0a1136");
    R(c, x + 2, 10, 5, 2, "#22347c");
    R(c, x + 1, 6, 7, 1, "#0d1744");
    c.drawImage(ecrire(ch, "#f6f1e3"), x + 2, 3);
    x += 10;
  }
  return c;
}

/** Les pions de la série : une flamme allumée ou éteinte. */
export function pionDeSerie(allume: boolean): Planche {
  return allume
    ? grille(["...f...", "..fEf..", "..fEEf.", ".fEeEf.", ".fEejEf", "fEejjEf", "fEejqEf", ".fEjEf.", "..fff.."], PAL)
    : grille(["...k...", "..kdk..", "..kddk.", ".kdddk.", ".kddddk", "kdddddk", "kdddddk", ".kdddk.", "..kkk.."], { k: PAL.k, d: "#3a4a8c" });
}

/** Une petite pièce d'or, sur 9 cases : le signe des prix. */
export function pieceMini(): Planche {
  const c = new Planche(9, 9);
  ell(c, 4.5, 4.5, 4.4, 4.4, PAL.k);
  ell(c, 4.5, 4.5, 3.4, 3.4, "#ffd84a");
  R(c, 3, 2, 2, 1, "#fffbe6");
  R(c, 5, 5, 2, 2, "#d9981b");
  return c;
}
