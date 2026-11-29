/**
 * Les icônes du kit en pixels de « Mon Gaulois » : celles de la maquette validée par le pilote (planche de Claude Fable 5.2,
 * 19-21 novembre 2026), recopiées dessin pour dessin, et deux de plus dessinées par Claude Fable 5.2 le 21 novembre 2026 pour
 * le site, « Ma carte » et « Retour au site ».
 *
 * - Les grandes, sur 24 cases, en couleur, avec leur cerne d'encre et leur volume (lumière en haut à gauche) : les tuiles du hall
 *   et les chiffres de « Ma carte » ; depuis le soir du 21 novembre 2026 (Claude Fable 5.2, demande du pilote : des icônes
 *   plutôt que des mots), les rayons de la boutique et son filtre « Tout » (`rayon-…`), les titres et boutons de la boutique
 *   et du marché (`action-…`).
 * - Les fines, sur 48 cases, montrées à la même taille : celles du hall (`…-fine`) et, depuis le 29 novembre 2026, les huit
 *   parties du corps du vestiaire (`trait-…`), un même buste où seule la partie est en couleur.
 * - Les petites, sur 16 cases, en blanc : les boutons bleus de la barre du jeu (pause, son, musique, thème, retour au site,
 *   retour au hall de « Ma carte »).
 *
 * Aucune ne rappelle une œuvre existante. Voir « Le kit du jeu » dans docs/DESIGN.md.
 */
import { PAL } from "./palette";
import { Planche, R, cerne, ell, etoile5, grille, lig, lireCouleur, marge, poly, rr, volume } from "./planche";

/** Les petites icônes blanches, sur 16 cases, en rangées de lettres (`w` crème, `W` son ombre). */
const PETITES = {
  pause: ["................", "................", "................", "....kkkk.kkkk...", "....kwwk.kwwk...", "....kwwk.kwwk...", "....kwwk.kwwk...", "....kwwk.kwwk...", "....kwwk.kwwk...", "....kWWk.kWWk...", "....kkkk.kkkk...", "................", "................", "................", "................", "................"],
  jouer: ["................", "................", ".....kk.........", ".....kwkk.......", ".....kwwwkk.....", ".....kwwwwwkk...", ".....kwwwwwwwk..", ".....kwwwwwkk...", ".....kwwwkk.....", ".....kWkk.......", ".....kk.........", "................", "................", "................", "................", "................"],
  soleil: ["................", "................", ".......yy.......", "....y..yy..y....", ".....y....y.....", "......yyyy......", "...yy.yYyy.yy...", "...yy.yyyy.yy...", "......yyyy......", ".....y....y.....", "....y..yy..y....", ".......yy.......", "................", "................", "................", "................"],
  son: ["................", "................", "........w.......", ".......ww..w....", "......www...w...", "...wwwwww.w.w...", "...wwwwww.w.w...", "...wwwwww.w.w...", "......www...w...", ".......ww..w....", "........w.......", "................", "................", "................", "................", "................"],
  muet: ["................", "................", "........w.......", ".......ww.......", "......www.......", "...wwwwww.w.w...", "...wwwwww..w....", "...wwwwww.w.w...", "......www.......", ".......ww.......", "........w.......", "................", "................", "................", "................", "................"],
  musique: ["................", "................", ".......wwwww....", ".......wwwwww...", ".......w...ww...", ".......w....w...", ".......w........", ".......w........", "....wwww........", "...wwwww........", "...wwwww........", "....www.........", "................", "................", "................", "................"],
  silence: ["................", "................", ".......wwwww.w..", ".......wwwwww...", ".......w..www...", ".......w.w..w...", ".......ww.......", ".......w........", "....wwww........", "...wwwww........", "..wwwwww........", ".w..www.........", "................", "................", "................", "................"],
  lune: ["................", "................", "......wwww......", ".....wwww.......", "....wwww........", "....www.........", "....www.........", "....wwww........", "....wwwww..w....", ".....wwwwwww....", "......wwwww.....", "................", "................", "................", "................", "................"],
  // Le retour au hall du jeu, « Ma carte » (28 novembre 2026) : une flèche vers la gauche, cernée comme « jouer ».
  hall: ["................", "................", "......kk........", ".....kwk........", "....kwwkkkkkkk..", "...kwwwwwwwwwwk.", "..kwwwwwwwwwwwk.", "...kwWWWWWWWWWk.", "....kwWkkkkkkk..", ".....kWk........", "......kk........", "................", "................", "................", "................", "................"],
  // L'appel du clan (28 novembre 2026) : un cor dont le son part à droite, dans la barre du jeu.
  cor: ["................", "................", ".........kkk....", "........kwwwk...", ".......kwwwwk..w", "kkk...kwwwwwk...", "kwwkkkwwwwwwk.w.", "kwwwwwwwwwwwk.w.", "kwWkkkwwwwwwk.w.", "kkk...kwwwwwk...", ".......kwwwwk..w", "........kWWWk...", ".........kkk....", "................", "................", "................"],
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : un cadre de porte ouvert, et une flèche qui en sort.
  retour: ["................", "................", ".......wwwwww...", ".......w....w...", "....w..w....w...", "...ww.......w...", "..wwwwwwww..w...", "..wwwwwwww..w...", "...ww.......w...", "....w..w....w...", ".......w....w...", ".......WWWWWW...", "................", "................", "................", "................"],
} as const;

export type NomDePetiteIcone = keyof typeof PETITES;
export const PETITES_ICONES = Object.keys(PETITES) as NomDePetiteIcone[];

/** Une petite icône blanche, sur 16 cases. */
export function petiteIcone(nom: NomDePetiteIcone): Planche {
  return grille(PETITES[nom], PAL);
}

/** Un dessin sur 24 cases : la marge d'une case effacée, puis le cerne et le volume, sauf finition à part. */
const faire =
  (dessin: (g: Planche) => void, fini?: (p: Planche) => Planche) =>
  (): Planche => {
    const cv = new Planche(24, 24);
    dessin(cv);
    marge(cv, 24);
    return fini ? fini(cv) : volume(cerne(cv));
  };

const { k, o, O, y, Y, r, R: Rg, p, b, B, c, w, W, g: vf, G, h, v, V, l, s, S, t, m, M, N, e, E, j, f, q } = PAL;

/** La peau des icônes (celle du portrait de « Ma carte »), sa lumière et son ombre ; le roux de la barbe. */
const PEAU = "#f2c79a";
const PEAU_CLAIRE = "#ffe3c4";
const PEAU_OMBRE = "#d39b68";
const ROUX = "#d9742a";
const ROUX_CLAIR = "#f5a35a";
const ROUX_OMBRE = "#a04a14";

/**
 * Une icône fine (28 novembre 2026, essai demandé par le pilote : des icônes « au niveau des cartes ») : 48 cases au lieu
 * de 24, montrées à la même taille, une case par pixel d'écran au lieu de deux. Le cerne fait deux cases, l'épaisseur du
 * trait du reste du kit ; la lumière et l'ombre des bords, une case, plus fines.
 */
const fine =
  (dessin: (g: Planche) => void, lumieres?: (g: Planche) => void) =>
  (): Planche => {
    const cv = new Planche(48, 48);
    dessin(cv);
    marge(cv, 48);
    const fait = volume(cerne(cerne(cv)));
    // Les lumières (étincelles, éclats) se posent après le cerne : sans trait, elles restent fines.
    lumieres?.(fait);
    return fait;
  };

/**
 * Les huit parties du corps du vestiaire, redessinées le 29 novembre 2026 (demande du pilote : « inspire-toi de ce qui se
 * fait dans les jeux », « je veux que ça soit cohérent ») : comme dans l'éditeur de personnage d'un jeu, chaque icône montre
 * le même buste, à la même place et à la même taille, en 48 cases comme les icônes fines du hall. Le buste est un mannequin
 * clair ; seule la partie de l'icône est en couleur : le corps, la peau (deux teintes), les cheveux, leur couleur (trois
 * mèches), la barbe, les yeux, la bouche, la cicatrice. Avant, un petit personnage entier, une petite tête sous de très gros
 * cheveux, une bouche et un œil en très grand : chaque icône à son échelle.
 */
interface Teintes {
  clair: string;
  base: string;
  ombre: string;
  trait: string;
}
const MANNEQUIN: Teintes = { clair: "#f3f6ff", base: "#dce3f8", ombre: "#a9b4dc", trait: "#66739f" };
const PEAU_DU_BUSTE: Teintes = { clair: PEAU_CLAIRE, base: PEAU, ombre: PEAU_OMBRE, trait: "#8a5530" };
const PEAU_FONCEE: Teintes = { clair: "#b07448", base: "#8d5630", ombre: "#64391b", trait: "#3a1d0b" };

/** Le centre de la tête et ses deux rayons : son axe passe entre les colonnes 23 et 24. */
const TETE = { x: 24, y: 19.5, rx: 10, ry: 12 } as const;

/** Le cou et les épaules, de face, l'épaule droite dans l'ombre. */
function epaules(g: Planche, t: Teintes): void {
  poly(g, [[6, 45], [7, 40], [11, 36], [18, 33.5], [30, 33.5], [37, 36], [41, 40], [42, 45]], t.base);
  poly(g, [[33, 34.5], [37, 36], [41, 40], [42, 45], [35, 45]], t.ombre);
  lig(g, 10, 39, 15, 36, t.clair);
  R(g, 20, 27, 8, 8, t.base);
  R(g, 20, 29, 8, 3, t.ombre);
}

/** La tête et ses oreilles, la joue droite dans l'ombre. */
function tete(g: Planche, t: Teintes): void {
  ell(g, 13.6, 21, 2.4, 3.4, t.base);
  ell(g, 34.4, 21, 2.4, 3.4, t.base);
  R(g, 34, 20, 1, 3, t.ombre);
  ell(g, TETE.x, TETE.y, TETE.rx, TETE.ry, t.base);
  ell(g, 29.5, 24, 3.6, 6.5, t.ombre);
  ell(g, 28.6, 23.2, 3.6, 6.8, t.base);
  ell(g, 19.5, 12.5, 3, 2.2, t.clair);
}

/** Les traits du mannequin : deux yeux ronds, le nez, une bouche en trait. */
function traits(g: Planche, t: Teintes, { yeux = true, bouche = true }: { yeux?: boolean; bouche?: boolean } = {}): void {
  if (yeux) for (const x of [19, 27]) R(g, x, 19, 2, 3, t.trait);
  R(g, 23, 22, 2, 2, t.ombre);
  if (bouche) {
    R(g, 21, 27, 6, 1, t.trait);
    R(g, 20, 26, 1, 1, t.trait);
    R(g, 27, 26, 1, 1, t.trait);
  }
}

/** Le buste entier : épaules, tête, traits. */
function buste(g: Planche, corps: Teintes = MANNEQUIN, visage: Teintes = MANNEQUIN, options?: { yeux?: boolean; bouche?: boolean }): void {
  epaules(g, corps);
  tete(g, visage);
  traits(g, visage, options);
}

/** Repeint d'une autre teinte les cases d'une teinte, à droite de `x0` : la moitié foncée de la peau. */
function teinterADroite(g: Planche, x0: number, de: Teintes, vers: Teintes): void {
  const paires = (["clair", "base", "ombre", "trait"] as const).map((cle) => [lireCouleur(de[cle]), lireCouleur(vers[cle])] as const);
  for (let y = 0; y < g.height; y++)
    for (let x = x0; x < g.width; x++) {
      const c = g.couleur(x, y);
      if (!c) continue;
      const paire = paires.find(([avant]) => avant[0] === c[0] && avant[1] === c[1] && avant[2] === c[2]);
      if (paire) g.poser(x, y, paire[1]);
    }
}

/** Les teintes d'une chevelure : la lumière, la mèche, l'ombre. */
type Meche = readonly [string, string, string];
const BLOND: Meche = ["#fff3a6", PAL.y, PAL.O];
const ROUSSE: Meche = [ROUX_CLAIR, ROUX, ROUX_OMBRE];
const GUEDE: Meche = [PAL.c, PAL.B, PAL.b];

/**
 * La chevelure : la masse derrière la tête, puis la frange et les mèches des tempes devant le front, et deux tresses baguées
 * de rouge sur les épaules. `teinte` donne la couleur d'une colonne : une seule pour les cheveux, trois pour leur couleur.
 */
function chevelure(g: Planche, teinte: (x: number) => Meche, devant: boolean): void {
  const peindre = (pts: readonly (readonly [number, number])[], rang: 0 | 1 | 2): void => poly(g, pts, (x) => teinte(x)[rang]);
  if (!devant) {
    peindre([[11, 14], [14, 7], [20, 3.5], [28, 3.5], [34, 7], [37, 14], [38, 26], [36, 33], [12, 33], [10, 26]], 1);
    peindre([[30, 6], [34, 8], [37, 14], [38, 26], [36, 33], [32, 33], [34, 22]], 2);
    return;
  }
  // La frange, qui couvre le haut du front, et les mèches des tempes.
  peindre([[13, 15], [15, 9], [20, 5.5], [28, 5.5], [33, 9], [35, 15], [34, 19], [31, 13], [26, 11], [21, 12], [16, 15], [14, 21]], 1);
  peindre([[16, 9], [20, 6.5], [24, 6.5], [19, 10], [16, 13]], 0);
  lig(g, 21, 7, 25, 11, teinte(23)[2]);
  lig(g, 27, 8, 31, 12, teinte(29)[2]);
  // Les tresses, sur les épaules, et leurs bagues.
  for (const x0 of [10, 34]) {
    const t = teinte(x0 + 1);
    for (let y = 24; y < 41; y += 3) {
      R(g, x0, y, 4, 2, t[1]);
      R(g, x0 + 1, y + 2, 2, 1, t[2]);
      R(g, x0, y, 2, 1, t[0]);
    }
    R(g, x0 - 1, 30, 6, 2, PAL.R);
    R(g, x0 - 1, 30, 6, 1, PAL.p);
    R(g, x0 + 1, 41, 2, 2, t[1]);
  }
}

/** Les cheveux de couleur : trois mèches côte à côte, une blonde, une rousse, une bleu de guède. */
const TROIS_MECHES = (x: number): Meche => (x < 19 ? BLOND : x < 29 ? ROUSSE : GUEDE);

/** Les grandes icônes, sur 24 cases (ou 48 pour les fines). */
const GRANDES = {
  // « Ma carte » (Claude Fable 5.2, 21 novembre 2026) : une carte à collectionner au cadre d'or, un portrait sur ciel bleu,
  // un bandeau tricolore, et une seconde carte glissée derrière.
  "ma-carte": faire((g) => {
    poly(g, [[1, 8], [8, 5], [8, 21], [4, 22]], B);
    lig(g, 2, 8, 5, 7, c);
    lig(g, 2, 10, 4, 20, b);
    R(g, 3, 9, 2, 1, w);
    R(g, 3, 11, 2, 1, w);
    R(g, 5, 2, 1, 20, k);
    rr(g, 6, 1, 16, 22, 1, O);
    R(g, 7, 1, 14, 1, Y);
    R(g, 6, 2, 1, 19, y);
    R(g, 7, 2, 1, 19, y);
    R(g, 20, 3, 2, 19, o);
    R(g, 7, 21, 14, 2, o);
    R(g, 8, 2, 3, 1, Y);
    R(g, 8, 3, 12, 12, k);
    R(g, 9, 4, 10, 10, "#7fb0ff");
    R(g, 9, 4, 10, 2, "#cfe2ff");
    R(g, 9, 11, 10, 3, B);
    R(g, 11, 11, 6, 3, Rg);
    R(g, 10, 12, 8, 2, Rg);
    R(g, 11, 11, 6, 1, p);
    R(g, 13, 11, 2, 1, "#f2c79a");
    R(g, 13, 12, 2, 2, y);
    R(g, 12, 6, 4, 5, "#f2c79a");
    R(g, 12, 9, 4, 1, y);
    R(g, 12, 10, 1, 1, y);
    R(g, 15, 10, 1, 1, y);
    R(g, 12, 5, 4, 1, y);
    R(g, 11, 6, 6, 1, y);
    R(g, 11, 7, 1, 3, y);
    R(g, 16, 7, 1, 3, O);
    R(g, 15, 6, 2, 1, O);
    R(g, 13, 8, 1, 1, k);
    R(g, 15, 8, 1, 1, k);
    R(g, 8, 16, 12, 5, k);
    R(g, 9, 17, 3, 3, B);
    R(g, 12, 17, 4, 3, w);
    R(g, 16, 17, 3, 3, Rg);
    R(g, 9, 17, 3, 1, c);
    R(g, 12, 17, 4, 1, "#ffffff");
    R(g, 16, 17, 3, 1, p);
    R(g, 9, 19, 3, 1, b);
    R(g, 12, 19, 4, 1, W);
    R(g, 16, 19, 3, 1, r);
    R(g, 2, 2, 1, 3, Y);
    R(g, 1, 3, 3, 1, Y);
  }),
  // « Retour au site » (Claude Fable 5.2, 21 novembre 2026) : une porte de bois ouverte sur la lumière, une flèche d'or.
  retour: faire((g) => {
    rr(g, 9, 1, 14, 22, 1, M);
    R(g, 10, 1, 12, 1, N);
    R(g, 9, 2, 1, 20, N);
    R(g, 21, 3, 2, 19, m);
    R(g, 11, 3, 10, 19, k);
    R(g, 12, 4, 8, 18, q);
    R(g, 12, 4, 8, 3, Y);
    R(g, 12, 18, 8, 4, y);
    poly(g, [[15, 3], [21, 3], [21, 22], [15, 22]], k);
    poly(g, [[16, 6], [20, 4], [20, 22], [16, 22]], B);
    R(g, 16, 6, 1, 16, c);
    R(g, 19, 5, 1, 17, b);
    R(g, 17, 8, 2, 4, "#2459e6");
    R(g, 17, 15, 2, 5, "#2459e6");
    R(g, 17, 13, 1, 1, y);
    R(g, 9, 22, 14, 1, S);
    const fleche = (dx: number, dy: number, coul: string): void => {
      poly(g, [[1 + dx, 12.5 + dy], [7 + dx, 6.5 + dy], [7 + dx, 18.5 + dy]], coul);
      R(g, 7 + dx, 10 + dy, 8, 5, coul);
    };
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) fleche(dx, dy, k);
    fleche(0, 0, y);
    R(g, 7, 10, 8, 1, Y);
    lig(g, 2, 12, 6, 8, Y);
    R(g, 7, 14, 8, 1, O);
    lig(g, 3, 14, 6, 17, O);
    R(g, 6, 16, 1, 2, O);
  }),
  vestiaire: faire((g) => {
    poly(g, [[8, 3], [16, 3], [22, 7], [23, 12], [19, 13], [18, 10], [18, 22], [6, 22], [6, 10], [5, 13], [1, 12], [2, 7]], B);
    R(g, 15, 10, 3, 12, "#2459e6");
    R(g, 17, 10, 1, 12, b);
    lig(g, 6, 10, 6, 13, b);
    lig(g, 17, 10, 17, 13, b);
    poly(g, [[8, 3], [16, 3], [12, 9]], "#f2c79a");
    lig(g, 8, 3, 11, 8, y);
    lig(g, 15, 3, 12, 8, y);
    lig(g, 9, 3, 11, 7, O);
    lig(g, 14, 3, 12, 7, O);
    lig(g, 9, 11, 9, 14, "#2459e6");
    lig(g, 13, 12, 13, 14, "#2459e6");
    R(g, 6, 15, 12, 3, O);
    R(g, 6, 15, 12, 1, y);
    R(g, 6, 17, 12, 1, o);
    R(g, 10, 14, 4, 5, Y);
    R(g, 11, 15, 2, 3, o);
    R(g, 6, 20, 12, 1, y);
    R(g, 6, 21, 12, 1, b);
    lig(g, 2, 11, 4, 12, y);
    lig(g, 19, 12, 21, 11, y);
    R(g, 4, 7, 3, 1, c);
    R(g, 9, 4, 1, 1, c);
  }),
  // Le pass (« Le sentier » jusqu'au 21 novembre 2026) : un fanion planté sur une colline, au bout d'un chemin de pierre.
  sentier: faire((g) => {
    ell(g, 11, 26, 13, 9, G);
    ell(g, 15, 28, 13, 9, vf);
    R(g, 3, 19, 2, 1, h);
    R(g, 18, 20, 2, 1, h);
    poly(g, [[8, 23], [17, 23], [14, 18], [10, 18]], t);
    poly(g, [[10, 18], [14, 18], [13, 15], [11, 15]], S);
    lig(g, 9, 21, 15, 21, S);
    lig(g, 11, 19, 13, 19, s);
    lig(g, 12, 22, 12, 22, s);
    R(g, 11, 3, 2, 13, M);
    R(g, 11, 3, 1, 13, N);
    poly(g, [[13, 3], [22, 6.5], [13, 10]], Rg);
    lig(g, 13, 3, 19, 5, p);
    poly(g, [[13, 8], [18, 8], [13, 10]], r);
    R(g, 15, 5, 2, 2, w);
    R(g, 10, 1, 4, 2, y);
    R(g, 11, 1, 1, 1, Y);
  }),
  forge: faire((g) => {
    poly(g, [[1, 13], [6, 11], [19, 11], [22, 12], [22, 14], [17, 16], [6, 16], [5, 14]], S);
    R(g, 6, 11, 13, 1, t);
    R(g, 6, 15, 11, 1, s);
    R(g, 17, 12, 4, 1, t);
    poly(g, [[8, 16], [16, 16], [15, 19], [9, 19]], s);
    poly(g, [[5, 22], [19, 22], [17, 19], [7, 19]], S);
    R(g, 5, 21, 14, 1, s);
    R(g, 8, 19, 8, 1, t);
    lig(g, 7, 9, 13, 3, M, 2);
    lig(g, 7, 9, 13, 3, N, 1);
    poly(g, [[12, 3], [16, 7], [20, 4], [16, 0.5]], S);
    lig(g, 13, 3, 16, 1, t);
    lig(g, 16, 6, 19, 4, s);
    R(g, 20, 8, 1, 1, Y);
    R(g, 22, 9, 1, 1, y);
    R(g, 19, 9, 1, 1, y);
    R(g, 21, 6, 1, 1, y);
    R(g, 3, 9, 1, 1, y);
  }),
  // La forge, fine (48 cases) : l'enclume d'acier sur son pied, une barre chauffée au rouge dessus, le marteau qui frappe
  // et les étincelles.
  "forge-fine": fine(
    (g) => {
      // Le pied de l'enclume, sa taille, sa table et la bigorne à gauche : l'acier en quatre tons.
      poly(g, [[11, 43], [37, 43], [33, 37], [15, 37]], S);
      R(g, 11, 41, 26, 2, s);
      R(g, 16, 37, 16, 1, t);
      R(g, 13, 39, 4, 2, "#6b7896");
      poly(g, [[17, 31], [31, 31], [29, 37], [19, 37]], "#6b7896");
      R(g, 19, 32, 3, 4, S);
      R(g, 27, 32, 2, 5, s);
      poly(g, [[3, 25], [9, 22], [12, 21], [39, 21], [44, 22], [44, 27], [35, 31], [13, 31], [10, 27]], S);
      R(g, 12, 21, 27, 2, t);
      R(g, 14, 23, 20, 2, "#a9b4cf");
      R(g, 13, 29, 22, 2, s);
      R(g, 15, 27, 18, 2, "#6b7896");
      lig(g, 4, 25, 10, 23, t);
      R(g, 40, 23, 3, 3, t);
      R(g, 36, 27, 6, 1, s);
      // La barre chauffée : le rouge, l'orange, le jaune au cœur.
      rr(g, 18, 18, 15, 4, 1, E);
      R(g, 19, 18, 13, 2, e);
      R(g, 21, 18, 9, 1, j);
      R(g, 23, 18, 4, 1, q);
      // Le marteau : le manche de bois, la tête d'acier qui vient de frapper.
      lig(g, 10, 17, 25, 6, m, 3);
      lig(g, 10, 16, 24, 6, N, 1);
      poly(g, [[22, 6], [28, 1], [37, 8], [31, 13]], S);
      poly(g, [[25, 5], [28, 2], [32, 5], [29, 8]], t);
      lig(g, 31, 12, 36, 8, s);
      R(g, 33, 9, 2, 2, "#6b7896");
    },
    (g) => {
      // La lueur de la barre sur la table, puis les étincelles, sans trait.
      R(g, 17, 22, 17, 1, "#ffb07a");
      for (const [x, yy, coul] of [[37, 15, Y], [39, 13, y], [41, 11, j], [38, 17, y], [41, 16, Y], [43, 18, j], [35, 13, j], [14, 14, y], [12, 16, Y], [16, 12, j], [40, 20, Y]] as const) R(g, x, yy, 1, 1, coul);
      R(g, 39, 9, 1, 3, Y);
      R(g, 38, 10, 3, 1, Y);
      R(g, 42, 14, 1, 1, "#ffffff");
    },
  ),
  // La boutique, fine (48 cases) : l'étal sous son auvent rayé à festons, ses deux poteaux, son comptoir de planches, et
  // dessus une pile de statères, une fiole bleue et une pomme.
  "boutique-fine": fine((g) => {
    R(g, 6, 17, 4, 27, M);
    R(g, 6, 17, 1, 27, N);
    R(g, 38, 17, 4, 27, M);
    R(g, 38, 17, 1, 27, N);
    R(g, 10, 19, 28, 13, "#2b1a0d");
    R(g, 10, 19, 28, 2, "#1a0f06");
    // L'auvent : des bandes rouges et blanches, une lumière en haut, des festons en bas.
    poly(g, [[2, 17], [8, 4], [40, 4], [46, 17]], (x, yy) => (Math.floor((x - 2) / 6) % 2 ? (yy >= 14 ? W : w) : yy >= 14 ? r : yy <= 5 ? p : Rg));
    R(g, 8, 4, 32, 1, "#ffffff");
    for (let x = 2; x < 46; x++) {
      const rouge = Math.floor((x - 2) / 6) % 2 === 0;
      const creux = (x - 2) % 6;
      if (creux >= 1 && creux <= 4) R(g, x, 17, 1, creux === 1 || creux === 4 ? 1 : 2, rouge ? r : W);
    }
    // Le comptoir : sa planche du dessus, sa façade en planches.
    R(g, 4, 31, 40, 4, N);
    R(g, 4, 31, 40, 1, "#f2cf9a");
    R(g, 4, 34, 40, 1, M);
    R(g, 6, 35, 36, 9, M);
    for (const x of [14, 23, 32]) R(g, x, 35, 1, 9, m);
    R(g, 6, 43, 36, 1, m);
    // La pile de statères.
    for (const [cy, n] of [[28, 0], [26, 1], [24, 2]] as const) {
      ell(g, 15, cy + 1, 4.5, 1.8, o);
      ell(g, 15, cy, 4.5, 1.8, n === 2 ? y : O);
    }
    R(g, 13, 23, 3, 1, Y);
    // La fiole bleue, son bouchon, son reflet.
    rr(g, 21, 20, 7, 11, 2, B);
    R(g, 23, 17, 3, 3, c);
    R(g, 23, 16, 3, 1, M);
    R(g, 22, 22, 1, 6, c);
    R(g, 22, 27, 5, 3, b);
    // La pomme, sa feuille, sa lumière.
    ell(g, 34, 27.5, 4, 3.6, Rg);
    ell(g, 35, 29, 2.6, 1.8, r);
    R(g, 34, 22, 1, 2, m);
    R(g, 35, 22, 2, 1, vf);
    R(g, 32, 25, 2, 1, p);
  }),
  // Le marché, fin (48 cases, 29 novembre 2026) : la balance d'or de « action-marche », en grand : à gauche une pile de
  // statères, à droite une pierre bleue, le fléau d'équilibre sur son pied.
  "marche-fine": fine(
    (g) => {
      // Le pied et le mât.
      poly(g, [[13, 45], [35, 45], [31, 39], [17, 39]], O);
      R(g, 17, 39, 14, 1, y);
      R(g, 13, 44, 22, 1, o);
      R(g, 22, 9, 4, 30, O);
      R(g, 22, 9, 1, 30, y);
      R(g, 25, 9, 1, 30, o);
      // Le fléau, sa lumière, son ombre, et la boule du haut.
      R(g, 4, 10, 40, 3, y);
      R(g, 4, 10, 40, 1, Y);
      R(g, 4, 12, 40, 1, O);
      rr(g, 20, 3, 8, 8, 3, y);
      R(g, 22, 5, 2, 2, Y);
      ell(g, 6, 13, 2, 2, O);
      ell(g, 42, 13, 2, 2, O);
      // Les chaînes.
      lig(g, 5, 14, 3, 29, S);
      lig(g, 7, 14, 15, 29, S);
      lig(g, 41, 14, 33, 29, S);
      lig(g, 43, 14, 45, 29, S);
      // Les deux plateaux.
      poly(g, [[2, 29], [18, 29], [15, 34], [5, 34]], O);
      R(g, 2, 29, 16, 1, y);
      R(g, 5, 33, 10, 1, o);
      poly(g, [[30, 29], [46, 29], [43, 34], [33, 34]], O);
      R(g, 30, 29, 16, 1, y);
      R(g, 33, 33, 10, 1, o);
      // La pile de statères.
      for (const [cy, n] of [[27, 0], [24, 1], [21, 2]] as const) {
        ell(g, 10, cy + 1, 5, 2, o);
        ell(g, 10, cy, 5, 2, n === 2 ? y : O);
      }
      R(g, 8, 20, 3, 1, Y);
      // La pierre bleue : ses faces, sa lumière.
      poly(g, [[32, 26], [35, 20], [41, 20], [44, 26], [38, 29]], B);
      poly(g, [[35, 20], [41, 20], [39, 23], [37, 23]], c);
      poly(g, [[38, 29], [44, 26], [39, 26]], b);
      R(g, 36, 21, 2, 1, "#ffffff");
    },
    (g) => {
      R(g, 13, 19, 1, 1, "#ffffff");
      R(g, 40, 18, 1, 1, "#ffffff");
    },
  ),
  // ——— Les dix autres icônes fines du hall (48 cases, 28 novembre 2026), sur l'idée de celles d'avant. ———

  // Le vestiaire : la tunique bleue, son torque d'or au col, sa ceinture bouclée, son ourlet d'or.
  "vestiaire-fine": fine((g) => {
    poly(g, [[13, 10], [19, 7], [29, 7], [35, 10], [44, 16], [40, 24], [35, 21], [35, 42], [13, 42], [13, 21], [8, 24], [4, 16]], B);
    poly(g, [[13, 14], [17, 12], [17, 42], [13, 42]], "#4f86ff");
    R(g, 31, 21, 4, 21, b);
    lig(g, 6, 16, 12, 12, "#7fa6ff");
    lig(g, 36, 12, 42, 17, b);
    poly(g, [[19, 7], [24, 13], [29, 7]], "#0b2a8a");
    lig(g, 18, 8, 24, 14, O, 2);
    lig(g, 24, 14, 30, 8, O, 2);
    lig(g, 18, 7, 23, 12, y);
    ell(g, 18, 8, 1.6, 1.6, y);
    ell(g, 30, 8, 1.6, 1.6, y);
    lig(g, 5, 17, 8, 23, O, 2);
    lig(g, 43, 17, 40, 23, O, 2);
    R(g, 13, 29, 22, 3, M);
    R(g, 13, 29, 22, 1, N);
    rr(g, 21, 28, 6, 5, 1, O);
    R(g, 21, 28, 6, 1, y);
    R(g, 23, 30, 2, 1, "#7a4f00");
    lig(g, 19, 34, 18, 40, b);
    lig(g, 29, 34, 30, 40, b);
    R(g, 13, 39, 22, 3, O);
    R(g, 13, 39, 22, 1, y);
  }),
  // Le pass : la butte verte, le chemin de pavés, le mât et son fanion rouge.
  "sentier-fine": fine(
    (g) => {
      // La butte : une colline, claire en haut à gauche, sombre en bas.
      poly(g, [[3, 45], [7, 37], [14, 31], [24, 28], [34, 30], [41, 35], [45, 45]], G);
      poly(g, [[3, 45], [5, 41], [45, 41], [45, 45]], vf);
      poly(g, [[9, 35], [15, 31], [24, 29], [21, 33], [12, 37]], "#6ee08a");
      R(g, 33, 34, 8, 1, vf);
      // Le chemin de pavés, du bas de la butte au pied du mât.
      for (const [x, yy] of [[8, 42], [12, 40], [16, 38], [20, 36], [23, 34], [26, 32]] as const) {
        rr(g, x, yy, 4, 2, 1, t);
        R(g, x, yy + 1, 4, 1, S);
      }
      R(g, 30, 8, 2, 23, M);
      R(g, 30, 8, 1, 23, N);
      ell(g, 31, 31, 3.5, 1.6, S);
      ell(g, 31, 6.5, 1.8, 1.8, y);
      poly(g, [[32, 9], [44, 13], [32, 18]], Rg);
      poly(g, [[32, 14], [44, 13], [32, 18]], r);
      lig(g, 33, 10, 40, 12, p);
      for (const [x, yy] of [[8, 34], [14, 33], [38, 37], [41, 35]] as const) {
        R(g, x, yy, 1, 2, vf);
        R(g, x + 1, yy - 1, 1, 2, vf);
      }
    },
    (g) => {
      R(g, 41, 6, 1, 3, Y);
      R(g, 40, 7, 3, 1, Y);
    },
  ),
  // Les boosters : le paquet bleu à bords sertis, son étoile d'or, sa bande bleu-blanc-rouge et son éclat.
  "pochettes-fine": fine(
    (g) => {
      R(g, 12, 6, 24, 36, B);
      R(g, 13, 7, 3, 34, "#4f86ff");
      R(g, 32, 7, 3, 34, b);
      R(g, 11, 3, 26, 4, t);
      R(g, 11, 41, 26, 4, t);
      for (let x = 11; x < 37; x += 2) {
        R(g, x, 2, 1, 1, t);
        R(g, x, 45, 1, 1, t);
        R(g, x, 6, 1, 1, S);
        R(g, x, 44, 1, 1, S);
      }
      poly(g, [[12, 30], [36, 19], [36, 25], [12, 36]], w);
      poly(g, [[12, 32], [36, 21], [36, 23], [12, 34]], Rg);
      poly(g, etoile5(23, 15, 7, 3), (x, yy) => (x + yy > 39 ? O : y));
      R(g, 22, 10, 2, 3, Y);
      lig(g, 15, 9, 15, 38, "#9cc2ff");
    },
    (g) => {
      R(g, 40, 5, 1, 7, Y);
      R(g, 37, 8, 7, 1, Y);
      R(g, 40, 8, 1, 1, "#ffffff");
      R(g, 7, 38, 1, 3, Y);
      R(g, 6, 39, 3, 1, Y);
    },
  ),
  // Pari : deux piles de statères, l'une haute, l'autre basse, et le grand point d'interrogation rouge.
  "pari-fine": fine((g) => {
    const piece = (cx: number, cy: number): void => {
      ell(g, cx, cy + 2, 9, 3.6, o);
      ell(g, cx, cy, 9, 3.6, O);
      ell(g, cx, cy - 0.8, 7, 2.3, y);
      R(g, cx - 5, cy - 2, 3, 1, Y);
    };
    for (const cy of [40, 34, 28, 22]) piece(13, cy);
    for (const cy of [40, 34]) piece(32, cy);
    for (let a = 200; a <= 420; a += 6) {
      const rad = (a * Math.PI) / 180;
      R(g, Math.round(37 + 5.2 * Math.cos(rad)) - 1, Math.round(9 + 4.8 * Math.sin(rad)) - 1, 3, 3, Rg);
    }
    lig(g, 40, 13, 37, 18, Rg, 3);
    R(g, 35, 18, 3, 4, Rg);
    rr(g, 35, 24, 4, 4, 1, Rg);
    lig(g, 33, 6, 36, 4, p);
    R(g, 35, 24, 1, 1, p);
  }),
  // Conseil : l'urne de bois cerclée de fer, sa serrure d'or, et la tablette cochée qui entre dans la fente.
  "conseil-fine": fine((g) => {
    rr(g, 6, 24, 36, 20, 2, M);
    R(g, 7, 25, 2, 18, N);
    for (const x of [15, 24, 33]) R(g, x, 25, 1, 18, m);
    for (const yy of [29, 37]) {
      R(g, 6, yy, 36, 2, "#6b7896");
      R(g, 6, yy, 36, 1, t);
    }
    R(g, 6, 42, 36, 2, m);
    R(g, 4, 20, 40, 5, N);
    R(g, 4, 20, 40, 1, "#f2c890");
    R(g, 4, 24, 40, 1, m);
    R(g, 14, 21, 20, 2, k);
    R(g, 16, 3, 16, 20, w);
    R(g, 16, 3, 16, 1, "#ffffff");
    R(g, 30, 4, 2, 18, W);
    lig(g, 19, 12, 23, 16, vf, 3);
    lig(g, 23, 16, 29, 8, vf, 3);
    lig(g, 19, 11, 23, 15, G);
    R(g, 14, 21, 2, 2, k);
    R(g, 32, 21, 2, 2, k);
    rr(g, 20, 31, 8, 6, 1, O);
    R(g, 20, 31, 8, 1, y);
    R(g, 23, 33, 2, 2, k);
  }),
  // La loterie : le ticket d'or penché, ses encoches, sa ligne de pointillés, son étoile frappée et ses éclats.
  "loterie-fine": fine(
    (g) => {
      poly(g, [[3, 19], [37, 6], [45, 25], [11, 39]], y);
      poly(g, [[7, 30], [41, 17], [45, 25], [11, 39]], "#f0b020");
      lig(g, 4, 19, 37, 6, Y);
      lig(g, 11, 39, 45, 25, O);
      g.clearRect(4, 27, 4, 4);
      g.clearRect(39, 13, 4, 4);
      for (let i = 0; i < 7; i++) R(g, 10 + Math.round(i * 1.1), 17 + i * 3, 1, 2, o);
      poly(g, etoile5(27, 21, 7, 3), (x, yy) => (x + yy > 48 ? o : O));
      R(g, 26, 16, 2, 3, Y);
      lig(g, 18, 31, 33, 25, o);
      lig(g, 20, 34, 30, 30, o);
    },
    (g) => {
      R(g, 41, 2, 1, 5, Y);
      R(g, 39, 4, 5, 1, Y);
      R(g, 5, 41, 1, 4, Y);
      R(g, 4, 42, 3, 1, Y);
    },
  ),
  // Le duel : deux épées croisées derrière le bouclier bleu-blanc-rouge cerclé d'or.
  "duel-fine": fine((g) => {
    for (const sens of [1, -1]) {
      const x0 = sens === 1 ? 6 : 42;
      const x1 = sens === 1 ? 41 : 7;
      lig(g, x0 + sens * 6, 36, x1, 6, t, 3);
      lig(g, x0 + sens * 6, 37, x1 + sens, 7, S);
      lig(g, x0 + sens * 3, 30, x0 + sens * 11, 38, O, 2);
      lig(g, x0, 42, x0 + sens * 6, 36, m, 3);
      ell(g, x0 - sens * 0.5, 43, 2, 2, y);
    }
    poly(g, [[12, 10], [36, 10], [36, 27], [24, 44], [12, 27]], O);
    poly(g, [[14, 12], [34, 12], [34, 26], [24, 41], [14, 26]], (x, yy) => {
      const bas = yy > 28;
      return x < 20.7 ? (bas ? b : B) : x < 27.4 ? (bas ? W : w) : bas ? r : Rg;
    });
    R(g, 15, 13, 1, 11, c);
    R(g, 13, 10, 23, 1, y);
    ell(g, 24, 11, 2, 1.5, y);
  }),
  // Le casino : un dé d'ivoire aux points rouges devant une pièce d'or frappée d'une étoile.
  "casino-fine": fine((g) => {
    ell(g, 32, 16, 11, 11, o);
    ell(g, 31.5, 15.5, 10, 10, O);
    ell(g, 31, 15, 8, 8, y);
    ell(g, 31, 15, 6, 6, O);
    poly(g, etoile5(31, 15, 4.5, 2), y);
    R(g, 26, 9, 3, 1, Y);
    poly(g, [[6, 22], [18, 16], [30, 22], [18, 28]], "#ffffff");
    poly(g, [[6, 22], [18, 28], [18, 44], [6, 38]], W);
    poly(g, [[18, 28], [30, 22], [30, 38], [18, 44]], "#e6e0d0");
    lig(g, 18, 28, 18, 44, "#9a937f");
    lig(g, 6, 22, 18, 28, "#b5ae99");
    lig(g, 18, 28, 30, 22, "#b5ae99");
    // Les points : un sur le dessus, deux à gauche, trois à droite, en cases pleines.
    rr(g, 16, 21, 4, 2, 1, Rg);
    for (const [x, yy] of [[9, 27], [13, 35], [21, 36], [23.5, 32], [26, 28]] as const) {
      R(g, Math.round(x), yy, 2, 3, Rg);
      R(g, Math.round(x), yy, 1, 1, p);
    }
  }),
  boutique: faire((g) => {
    R(g, 3, 9, 2, 13, M);
    R(g, 3, 9, 1, 13, N);
    R(g, 19, 9, 2, 13, M);
    R(g, 19, 9, 1, 13, N);
    R(g, 5, 10, 14, 6, "#2b1a0d");
    poly(g, [[1, 9], [4, 2], [20, 2], [23, 9]], (x, yy) => (Math.floor((x + 2) / 3) % 2 ? (yy >= 7 ? W : w) : yy >= 7 ? r : yy <= 2 ? p : Rg));
    for (let x = 1; x < 23; x++) if ((x + 2) % 3 !== 0) R(g, x, 9, 1, 1, Math.floor((x + 2) / 3) % 2 ? W : r);
    R(g, 2, 16, 20, 2, N);
    R(g, 2, 16, 20, 1, "#f2cf9a");
    R(g, 3, 18, 18, 4, M);
    R(g, 9, 18, 1, 4, m);
    R(g, 15, 18, 1, 4, m);
    R(g, 3, 21, 18, 1, m);
    ell(g, 8.5, 14, 2, 2, y);
    R(g, 8, 13, 1, 1, Y);
    R(g, 9, 15, 1, 1, O);
    R(g, 12, 12, 3, 4, B);
    R(g, 12, 11, 3, 1, c);
    R(g, 12, 12, 1, 4, c);
    ell(g, 17, 14.5, 1.5, 1.5, Rg);
    R(g, 17, 12, 1, 1, vf);
  }),
  // Les boosters (« Les pochettes » jusqu'au 21 novembre 2026) : un paquet serti, une écharpe tricolore, une étoile.
  pochettes: faire((g) => {
    for (let x = 5; x < 19; x++) {
      const cl = x % 2 ? t : S;
      R(g, x, 1 + (x % 2), 1, 3 - (x % 2), cl);
      R(g, x, 20, 1, 3 - (x % 2), cl);
    }
    R(g, 5, 4, 14, 1, s);
    R(g, 5, 19, 14, 1, s);
    R(g, 5, 5, 14, 14, B);
    R(g, 5, 5, 2, 14, c);
    R(g, 17, 5, 2, 14, b);
    for (let yy = 5; yy < 19; yy++)
      for (let x = 7; x < 17; x++) {
        const d = x + (yy - 5) * 0.8;
        if (d >= 20 && d < 21) R(g, x, yy, 1, 1, w);
        else if (d >= 21 && d < 24) R(g, x, yy, 1, 1, Rg);
        else if (d >= 24 && d < 25) R(g, x, yy, 1, 1, w);
        else if (d >= 9 && d < 10.5) R(g, x, yy, 1, 1, c);
      }
    g.drawImage(grille(["..y..", "yyYyy", ".yYy.", ".y.y."], PAL), 8, 8);
    R(g, 6, 6, 12, 1, "#e9eefb");
    for (let x = 6; x < 18; x += 2) R(g, x, 6, 1, 1, B);
    R(g, 21, 3, 1, 3, Y);
    R(g, 20, 4, 3, 1, Y);
  }),
  // La vitrine : une armoire de collection en bois, vitrée, ses étagères garnies.
  vitrine: (): Planche => {
    const cv = new Planche(24, 24);
    const g = cv;
    R(g, 4, 21, 3, 2, m);
    R(g, 17, 21, 3, 2, m);
    rr(g, 2, 1, 20, 21, 1, M);
    R(g, 2, 1, 20, 2, N);
    R(g, 2, 20, 20, 2, m);
    R(g, 2, 3, 1, 17, N);
    R(g, 21, 3, 1, 17, m);
    R(g, 4, 4, 16, 16, "#a9c8fb");
    R(g, 4, 4, 16, 2, "#e6f0ff");
    R(g, 4, 11, 16, 2, M);
    R(g, 4, 11, 16, 1, N);
    R(g, 6, 6, 4, 3, y);
    R(g, 6, 6, 1, 3, Y);
    R(g, 7, 9, 2, 1, O);
    R(g, 6, 10, 4, 1, O);
    R(g, 15, 6, 1, 5, Rg);
    R(g, 14, 7, 3, 3, Rg);
    R(g, 13, 8, 5, 1, Rg);
    R(g, 14, 7, 1, 1, p);
    R(g, 5, 14, 4, 6, B);
    R(g, 5, 14, 4, 1, c);
    R(g, 6, 16, 2, 2, w);
    R(g, 10, 14, 4, 6, V);
    R(g, 10, 14, 4, 1, l);
    R(g, 11, 16, 2, 2, w);
    R(g, 15, 14, 4, 6, G);
    R(g, 15, 14, 4, 1, h);
    R(g, 16, 16, 2, 2, w);
    lig(g, 18, 5, 19, 4, "#ffffff");
    lig(g, 18, 7, 19, 6, "#ffffff");
    return volume(cerne(cv));
  },
  loterie: faire((g) => {
    poly(g, [[1, 10], [19, 3], [23, 13], [5, 20]], y);
    lig(g, 2, 10, 19, 4, Y);
    lig(g, 3, 11, 19, 5, "#fff2a8");
    lig(g, 6, 19, 22, 13, O);
    lig(g, 5, 18, 21, 12, "#f0b020");
    g.clearRect(2, 14, 3, 3);
    g.clearRect(20, 7, 3, 3);
    for (let i = 0; i < 9; i += 2) R(g, 8 + Math.round(i * 0.36), 8 + i, 1, 1, o);
    g.drawImage(grille(["...o...", "...o...", "ooooooo", ".ooooo.", "..ooo..", ".oo.oo.", "o.....o"], PAL), 12, 7);
    R(g, 15, 9, 1, 2, Y);
    R(g, 5, 12, 2, 1, o);
    R(g, 6, 14, 2, 1, o);
    R(g, 20, 1, 1, 3, Y);
    R(g, 19, 2, 3, 1, Y);
    R(g, 2, 20, 1, 3, Y);
    R(g, 1, 21, 3, 1, Y);
  }),
  xp: faire((g) => {
    poly(g, [[12, 1], [21, 7], [21, 17], [12, 23], [3, 17], [3, 7]], B);
    poly(g, [[12, 1], [3, 7], [3, 17], [12, 12]], "#7fb0ff");
    poly(g, [[12, 1], [21, 7], [21, 17], [12, 12]], "#4f86ff");
    poly(g, [[12, 12], [21, 17], [12, 23]], b);
    poly(g, [[12, 12], [3, 17], [12, 23]], "#2459e6");
    lig(g, 12, 2, 12, 11, c);
    lig(g, 4, 7, 11, 2, "#cfe2ff");
    lig(g, 7, 12, 11, 8, w, 2);
    lig(g, 12, 8, 16, 12, w, 2);
    lig(g, 7, 17, 11, 13, w, 2);
    lig(g, 12, 13, 16, 17, w, 2);
    R(g, 6, 8, 2, 1, "#ffffff");
    R(g, 5, 9, 1, 1, "#ffffff");
  }),
  victoire: faire((g) => {
    rr(g, 1, 4, 7, 8, 2, O);
    g.clearRect(3, 6, 3, 4);
    rr(g, 16, 4, 7, 8, 2, O);
    g.clearRect(18, 6, 3, 4);
    R(g, 1, 6, 1, 3, y);
    R(g, 16, 5, 5, 1, y);
    poly(g, [[5, 2], [19, 2], [18, 9], [15, 13], [9, 13], [6, 9]], y);
    poly(g, [[15, 3], [19, 3], [18, 9], [15, 13]], O);
    R(g, 7, 3, 2, 7, Y);
    R(g, 9, 3, 1, 4, "#fff2a8");
    R(g, 5, 2, 14, 1, Y);
    R(g, 12, 5, 1, 5, o);
    R(g, 10, 7, 5, 1, o);
    R(g, 11, 13, 2, 4, O);
    R(g, 11, 13, 1, 4, y);
    R(g, 10, 15, 4, 1, y);
    R(g, 7, 17, 10, 2, y);
    R(g, 7, 18, 10, 1, O);
    rr(g, 5, 19, 14, 4, 1, M);
    R(g, 6, 19, 12, 1, N);
    R(g, 6, 22, 12, 1, m);
    R(g, 9, 20, 6, 2, y);
    R(g, 9, 21, 6, 1, O);
  }),
  points: faire((g) => {
    poly(g, [[3, 2], [21, 2], [21, 12], [12, 22.5], [3, 12]], (x, yy) => (x > 12 + (yy > 12 ? 0 : 6) ? O : y));
    poly(g, [[5, 4], [19, 4], [19, 11.5], [12, 19.5], [5, 11.5]], (x, yy) => {
      const ombre = yy > 13;
      return x < 10 ? (ombre ? b : B) : x < 14 ? (ombre ? W : w) : ombre ? r : Rg;
    });
    R(g, 5, 4, 5, 1, c);
    R(g, 10, 4, 4, 1, "#ffffff");
    R(g, 14, 4, 5, 1, p);
    R(g, 6, 5, 1, 5, c);
    R(g, 3, 2, 18, 1, Y);
    R(g, 4, 3, 1, 1, Y);
    R(g, 20, 3, 1, 1, Y);
  }),
  flamme: faire(
    (g) => {
      poly(g, [[12, 1], [15, 6], [17, 4], [21, 11], [21, 16], [17, 23], [7, 23], [3, 16], [3, 11], [6, 7], [8, 10]], E);
      poly(g, [[12, 5], [14, 10], [16, 8], [19, 13], [18, 18], [15, 22], [9, 22], [6, 17], [6, 12], [8, 13]], e);
      poly(g, [[12, 10], [15, 14], [16, 18], [13, 22], [11, 22], [8, 18], [9, 14]], j);
      poly(g, [[12, 15], [14, 19], [12, 22], [10, 19]], q);
      R(g, 19, 5, 1, 1, e);
      R(g, 4, 4, 1, 1, j);
      R(g, 21, 8, 1, 1, j);
    },
    (cv) => cerne(cv, f),
  ),
  utilite: faire((g) => {
    ell(g, 12, 12, 10.6, 10.6, vf);
    ell(g, 12, 12, 9, 9, G);
    ell(g, 13, 13.5, 8, 7.5, "#35bd5e");
    ell(g, 11.5, 11.5, 7.6, 7.6, G);
    ell(g, 8.5, 7.5, 3, 1.8, h);
    R(g, 10, 6, 4, 12, w);
    R(g, 6, 10, 12, 4, w);
    R(g, 10, 17, 4, 1, W);
    R(g, 17, 10, 1, 4, W);
    R(g, 13, 14, 1, 4, W);
    R(g, 14, 13, 4, 1, W);
    R(g, 10, 6, 1, 4, "#ffffff");
    R(g, 6, 10, 4, 1, "#ffffff");
  }),
  niveau: faire((g) => {
    poly(g, etoile5(12, 12.6, 11.4, 5), (x, yy) => (x + yy > 27 ? v : V));
    poly(g, etoile5(12, 12.6, 6.2, 2.8), (x, yy) => (x + yy > 25 ? V : l));
    lig(g, 12, 2, 10, 8, l);
    lig(g, 3, 10, 8, 9, l);
    R(g, 11, 11, 2, 2, "#ffffff");
  }),

  // ——— Les huit parties du corps du vestiaire (29 novembre 2026) : le même buste, seule la partie en couleur. ———

  // Le corps : le cou, les épaules et le torse en chair, un torque d'or au cou ; la tête reste en mannequin.
  "trait-corps": fine((g) => {
    epaules(g, PEAU_DU_BUSTE);
    lig(g, 16, 40, 22, 41, PEAU_OMBRE);
    lig(g, 25, 41, 31, 40, PEAU_OMBRE);
    R(g, 23, 38, 2, 7, PEAU_OMBRE);
    tete(g, MANNEQUIN);
    traits(g, MANNEQUIN);
    lig(g, 17, 33, 21, 36, PAL.O, 2);
    R(g, 21, 36, 6, 2, PAL.O);
    lig(g, 27, 36, 31, 33, PAL.O, 2);
    R(g, 21, 36, 6, 1, PAL.y);
    ell(g, 17, 33, 1.6, 1.6, PAL.y);
    ell(g, 31, 33, 1.6, 1.6, PAL.O);
  }),
  // La peau : tout le buste en chair, une moitié claire, l'autre foncée.
  "trait-peau": fine((g) => {
    buste(g, PEAU_DU_BUSTE, PEAU_DU_BUSTE);
    teinterADroite(g, 24, PEAU_DU_BUSTE, PEAU_FONCEE);
  }),
  // Les cheveux : une chevelure blonde, frange et tresses baguées de rouge.
  "trait-cheveux": fine((g) => {
    chevelure(g, () => BLOND, false);
    buste(g);
    chevelure(g, () => BLOND, true);
  }),
  // La couleur des cheveux et de la barbe : la même chevelure, en trois mèches, blonde, rousse et bleu de guède.
  "trait-couleur": fine((g) => {
    chevelure(g, TROIS_MECHES, false);
    buste(g);
    chevelure(g, TROIS_MECHES, true);
  }),
  // La barbe : une barbe rousse des tempes au torse, sa moustache, une bague d'or à la pointe.
  "trait-barbe": fine((g) => {
    buste(g, MANNEQUIN, MANNEQUIN, { bouche: false });
    poly(g, [[13, 17], [16, 17], [17, 24], [20, 28], [28, 28], [31, 24], [32, 17], [35, 17], [36, 25], [33, 33], [28, 39], [24, 43], [20, 39], [15, 33], [12, 25]], ROUX);
    poly(g, [[30, 24], [32, 17], [35, 17], [36, 25], [33, 33], [28, 39], [24, 43], [27, 36], [31, 30]], ROUX_OMBRE);
    for (const [x0, y0, x1, y1] of [[15, 22, 17, 30], [19, 31, 21, 37], [24, 32, 24, 39], [27, 31, 26, 36]] as const) lig(g, x0, y0, x1, y1, ROUX_CLAIR);
    poly(g, [[17, 27], [20, 24.5], [24, 25.5], [28, 24.5], [31, 27], [29, 28.5], [26, 27.5], [22, 27.5], [19, 28.5]], ROUX);
    lig(g, 19, 25, 23, 25, ROUX_CLAIR);
    R(g, 21, 28, 6, 1, PAL.f);
    R(g, 22, 40, 4, 2, PAL.O);
    R(g, 22, 40, 4, 1, PAL.y);
  }),
  // Les yeux : deux grands yeux bleus, leurs sourcils.
  "trait-yeux": fine((g) => {
    buste(g, MANNEQUIN, MANNEQUIN, { yeux: false });
    for (const cx of [20, 28]) {
      ell(g, cx, 20, 3.5, 2.7, "#ffffff");
      ell(g, cx, 20.2, 2, 2.3, PAL.B);
      R(g, cx - 1, 19, 2, 2, PAL.k);
      R(g, cx - 1, 18, 1, 1, "#ffffff");
      R(g, cx - 3, 17, 6, 1, PAL.k);
      lig(g, cx - 3, 15, cx + 2, 14, PAL.m, 2);
    }
  }),
  // La bouche : des lèvres rouges qui sourient, les dents.
  "trait-bouche": fine((g) => {
    buste(g, MANNEQUIN, MANNEQUIN, { bouche: false });
    poly(g, [[17, 26], [21, 24], [24, 25], [27, 24], [31, 26], [28, 30], [24, 31], [20, 30]], PAL.R);
    poly(g, [[17, 26], [21, 24], [24, 25], [27, 24], [31, 26], [24, 26.5]], PAL.r);
    poly(g, [[19, 26.5], [29, 26.5], [27, 29], [21, 29]], PAL.f);
    R(g, 20, 27, 8, 1, "#ffffff");
    R(g, 22, 30, 4, 1, PAL.p);
  }),
  // La cicatrice : une balafre recousue du front à la joue, l'œil fermé dessous.
  "trait-cicatrice": fine((g) => {
    buste(g);
    R(g, 26, 19, 4, 3, MANNEQUIN.base);
    R(g, 26, 20, 4, 1, MANNEQUIN.trait);
    lig(g, 31, 10, 25, 29, "#a3243a", 3);
    lig(g, 31, 10, 25, 29, "#ff7d92");
    for (const [x, yy] of [[30, 14], [29, 18], [27, 22], [26, 26]] as const) R(g, x - 2, yy, 5, 1, "#6a1020");
  }),

  // ——— Les rayons de la boutique. ———

  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : un casque de fer à bandeau d'or, sa crête rouge, ses deux joues.
  "rayon-tete": faire((g) => {
    poly(g, [[8, 4], [12, 1], [17, 2], [21, 6], [19, 6], [16, 4], [12, 4], [9, 6]], Rg);
    lig(g, 9, 4, 12, 2, p);
    lig(g, 17, 4, 20, 6, r);
    poly(g, [[3, 14], [3, 10], [6, 6], [10, 4], [14, 4], [18, 6], [21, 10], [21, 14]], S);
    poly(g, [[4, 13], [4, 10], [7, 7], [10, 5], [11, 5], [8, 8], [6, 11], [6, 13]], t);
    poly(g, [[16, 6], [18, 6], [21, 10], [21, 14], [18, 14], [18, 10]], s);
    R(g, 11, 4, 2, 10, t);
    R(g, 13, 5, 1, 9, s);
    R(g, 2, 13, 20, 3, O);
    R(g, 2, 13, 20, 1, y);
    R(g, 2, 15, 20, 1, o);
    for (const x of [4, 8, 15, 19]) R(g, x, 14, 1, 1, Y);
    R(g, 11, 13, 2, 8, O);
    R(g, 11, 13, 1, 8, y);
    poly(g, [[3, 16], [8, 16], [8, 19], [6, 22], [4, 21]], S);
    poly(g, [[16, 16], [21, 16], [20, 21], [18, 22], [16, 19]], s);
    R(g, 4, 16, 1, 4, t);
    R(g, 16, 16, 2, 2, S);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : un gilet vert sans manches, col de fourrure, lacé d'or sur le devant.
  "rayon-haut": faire((g) => {
    poly(g, [[5, 3], [9, 2], [15, 2], [19, 3], [19, 8], [20, 10], [20, 22], [4, 22], [4, 10], [5, 8]], G);
    R(g, 4, 10, 2, 12, h);
    R(g, 17, 9, 3, 13, vf);
    R(g, 5, 3, 1, 6, h);
    poly(g, [[9, 2], [15, 2], [12, 8]], PEAU);
    poly(g, [[7, 2], [9, 2], [12, 8], [12, 10]], w);
    poly(g, [[15, 2], [17, 2], [12, 10], [12, 8]], W);
    R(g, 6, 3, 2, 1, w);
    R(g, 16, 3, 2, 1, W);
    R(g, 11, 10, 2, 12, "#178038");
    for (const yy of [11, 14, 17]) {
      lig(g, 10, yy, 13, yy + 1, y);
      lig(g, 13, yy, 10, yy + 1, Y);
    }
    R(g, 4, 20, 16, 2, w);
    R(g, 4, 21, 16, 1, W);
    for (const x of [6, 9, 13, 16]) R(g, x, 20, 1, 1, W);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : des braies violettes à carreaux, ceinture de cuir à boucle d'or.
  "rayon-bas": faire((g) => {
    const carreau = (x: number, yy: number): string => (x % 4 === 1 || yy % 4 === 1 ? (x % 4 === 1 && yy % 4 === 1 ? l : "#a98bff") : x > 15 ? v : V);
    poly(g, [[5, 5], [19, 5], [20, 20], [13, 20], [12, 10], [11, 20], [4, 20]], carreau);
    g.clearRect(12, 12, 1, 9);
    R(g, 5, 9, 1, 11, l);
    R(g, 4, 2, 16, 3, M);
    R(g, 4, 2, 16, 1, N);
    R(g, 4, 4, 16, 1, m);
    R(g, 10, 1, 4, 5, y);
    R(g, 10, 1, 4, 1, Y);
    R(g, 11, 2, 2, 3, o);
    R(g, 3, 20, 9, 2, N);
    R(g, 13, 20, 8, 2, N);
    R(g, 3, 21, 9, 1, M);
    R(g, 13, 21, 8, 1, M);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une paire de bottes de cuir, revers de fourrure, lacets d'or.
  "rayon-pieds": faire((g) => {
    const botte = (dx: number, dy: number, cuir: string, clair: string, ombre: string): void => {
      poly(g, [[dx, dy + 2], [dx + 6, dy + 2], [dx + 6, dy + 9], [dx + 10, dy + 10], [dx + 12, dy + 13], [dx + 12, dy + 15], [dx, dy + 15]], cuir);
      R(g, dx, dy + 3, 1, 11, clair);
      lig(g, dx + 6, dy + 10, dx + 10, dy + 11, clair);
      R(g, dx, dy + 14, 12, 1, ombre);
      R(g, dx - 1, dy + 15, 14, 1, "#2b1a0d");
      R(g, dx - 1, dy, 8, 3, w);
      R(g, dx - 1, dy + 2, 8, 1, W);
      R(g, dx + 1, dy, 1, 1, W);
      R(g, dx + 4, dy + 1, 1, 1, W);
      for (const yy of [5, 7, 9]) R(g, dx + 3, dy + yy, 3, 1, y);
    };
    botte(3, 2, m, M, "#4a2a10");
    botte(8, 6, M, N, m);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une épée en travers, lame d'acier, garde et pommeau d'or.
  "rayon-arme": faire((g) => {
    poly(g, [[8, 13], [19, 2], [22, 1], [21, 4], [10, 15]], t);
    poly(g, [[9, 14], [21, 2], [22, 1], [21, 4], [10, 15]], S);
    lig(g, 9, 12, 18, 3, "#ffffff");
    lig(g, 6, 17, 3, 20, M, 2);
    lig(g, 6, 17, 4, 19, N);
    poly(g, [[5, 9], [7, 9], [15, 17], [15, 19], [13, 19], [5, 11]], y);
    lig(g, 6, 10, 13, 17, Y);
    lig(g, 7, 12, 13, 18, O);
    rr(g, 1, 19, 4, 4, 1, y);
    R(g, 2, 20, 1, 1, Y);
    R(g, 3, 21, 1, 1, O);
    R(g, 20, 8, 1, 3, Y);
    R(g, 19, 9, 3, 1, Y);
    R(g, 4, 4, 1, 1, Y);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une bannière rouge à deux pointes pendue à sa traverse, un soleil d'or.
  "rayon-banniere": faire((g) => {
    R(g, 11, 1, 2, 2, S);
    R(g, 1, 3, 22, 2, M);
    R(g, 1, 3, 22, 1, N);
    R(g, 1, 2, 2, 4, y);
    R(g, 21, 2, 2, 4, y);
    R(g, 1, 2, 2, 1, Y);
    R(g, 21, 2, 2, 1, Y);
    poly(g, [[4, 5], [20, 5], [20, 22], [16, 18], [12, 22], [8, 18], [4, 22]], Rg);
    R(g, 4, 5, 2, 15, p);
    R(g, 18, 5, 2, 15, r);
    R(g, 4, 6, 16, 2, y);
    R(g, 4, 6, 16, 1, Y);
    R(g, 4, 7, 16, 1, O);
    ell(g, 12, 13, 2.6, 2.6, y);
    for (const [x, yy] of [[12, 9], [12, 17], [8, 13], [16, 13]] as const) R(g, x - 0.5, yy - 0.5, 1, 1, y);
    for (const [x, yy] of [[9, 10], [14, 10], [9, 15], [14, 15]] as const) R(g, x, yy, 1, 1, O);
    R(g, 11, 12, 1, 1, Y);
    R(g, 13, 14, 1, 1, O);
  }),
  // Le familier (29 novembre 2026, l'emplacement du vestiaire sans nom écrit) : une patte, ses quatre doigts et son coussinet.
  "rayon-familier": faire((g) => {
    ell(g, 12, 15.5, 5.6, 4.6, M);
    ell(g, 12, 14.5, 4.4, 3.2, N);
    for (const [x, yy] of [[5.5, 9.5], [9.5, 5.5], [14.5, 5.5], [18.5, 9.5]] as const) {
      ell(g, x, yy, 2.3, 2.7, M);
      R(g, Math.round(x) - 1, Math.round(yy) - 2, 1, 1, N);
    }
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une tête de bête violette, oreilles dressées, yeux d'or, une étincelle.
  "rayon-uniques": faire((g) => {
    poly(g, [[2, 2], [8, 7], [16, 7], [22, 2], [22, 12], [18, 18], [14, 22], [10, 22], [6, 18], [2, 12]], V);
    poly(g, [[12, 7], [16, 7], [22, 2], [22, 12], [18, 18], [14, 22], [12, 22]], "#7a48ea");
    poly(g, [[4, 5], [7, 8], [4, 10]], p);
    poly(g, [[20, 5], [17, 8], [20, 10]], "#e86a8a");
    lig(g, 3, 4, 3, 11, l);
    lig(g, 9, 8, 11, 8, l);
    poly(g, [[5, 11], [10, 13], [9, 15], [6, 14]], y);
    poly(g, [[19, 11], [14, 13], [15, 15], [18, 14]], y);
    R(g, 8, 13, 1, 2, k);
    R(g, 15, 13, 1, 2, k);
    R(g, 6, 12, 1, 1, Y);
    R(g, 17, 12, 1, 1, Y);
    poly(g, [[9, 16], [15, 16], [14, 21], [10, 21]], l);
    R(g, 13, 17, 2, 4, "#b9a4f5");
    R(g, 11, 16, 2, 2, k);
    R(g, 11, 19, 2, 1, v);
    R(g, 10, 20, 1, 1, w);
    R(g, 13, 20, 1, 1, w);
    R(g, 12, 2, 1, 3, Y);
    R(g, 11, 3, 3, 1, Y);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une carte penchée dont la face brille en reflets d'arc-en-ciel, un éclat.
  "rayon-cartes": faire((g) => {
    const tour: [number, number][] = [[8, 1], [21, 4], [16, 23], [3, 20]];
    const face: [number, number][] = [[9.4, 3.4], [18.8, 5.6], [14.6, 20.8], [5.2, 18.6]];
    poly(g, tour, (x, yy) => (yy < 4 || x < 6 + (20 - yy) * 0.1 ? "#ffffff" : x > 17 - (yy - 4) * 0.22 ? S : t));
    const reflets = [p, "#ffd9a0", q, h, c, l] as const;
    poly(g, face, (x, yy) => reflets[Math.floor((x + yy * 1.4 + 40) / 3.2) % reflets.length]!);
    lig(g, 9, 9, 15, 5, "#ffffff");
    lig(g, 8, 15, 16, 9, "#ffffff");
    lig(g, 10, 18, 15, 14, "#ffffff");
    R(g, 19, 13, 1, 7, Y);
    R(g, 16, 16, 7, 1, Y);
    R(g, 18, 15, 3, 3, Y);
    R(g, 19, 16, 1, 1, "#ffffff");
    R(g, 3, 4, 1, 3, Y);
    R(g, 2, 5, 3, 1, Y);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : un cadre d'or vide, coins sculptés sertis de rouge, blason bleu en haut.
  "rayon-cadres": faire((g) => {
    rr(g, 2, 3, 20, 19, 1, O);
    R(g, 3, 3, 18, 1, Y);
    R(g, 2, 4, 1, 17, y);
    R(g, 3, 4, 2, 17, y);
    R(g, 5, 4, 14, 2, y);
    R(g, 19, 6, 3, 15, o);
    R(g, 5, 19, 16, 3, o);
    R(g, 6, 7, 12, 1, o);
    R(g, 6, 7, 1, 11, o);
    R(g, 17, 8, 1, 10, Y);
    R(g, 7, 18, 11, 1, Y);
    g.clearRect(7, 8, 10, 10);
    for (const [x, yy] of [[1, 2], [19, 2], [1, 18], [19, 18]] as const) {
      rr(g, x, yy, 4, 5, 1, y);
      R(g, x + 1, yy + 1, 2, 3, Rg);
      R(g, x + 1, yy + 1, 1, 1, p);
      R(g, x + 2, yy + 3, 1, 1, r);
    }
    poly(g, [[9, 1], [15, 1], [15, 4], [12, 7], [9, 4]], B);
    R(g, 9, 1, 6, 1, c);
    R(g, 9, 2, 1, 2, c);
    R(g, 14, 2, 1, 2, b);
    R(g, 11, 3, 2, 2, w);
    R(g, 9, 11, 2, 1, "#ffffff");
    R(g, 8, 12, 1, 1, "#ffffff");
    lig(g, 13, 16, 15, 14, "#ffffff");
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : six pavés aux six couleurs des raretés, rangés deux par deux : « Tout ».
  "rayon-tout": faire((g) => {
    const paves = [
      ["#4aa3ff", "#bfe0ff", "#1d6fd0"],
      ["#3a4fe8", "#aab4ff", "#2a37b8"],
      ["#9b4dff", "#dcc6ff", "#6a22cf"],
      ["#ff2e4a", "#ffb0ba", "#b8122a"],
      ["#f2b632", "#fff1a8", "#a8700a"],
      ["#19d3c5", "#b5f5ee", "#0b7f77"],
    ] as const;
    paves.forEach(([corps, clair, ombre], i) => {
      const x = 2 + (i % 2) * 11;
      const yy = 2 + Math.floor(i / 2) * 7;
      rr(g, x, yy, 9, 6, 1, corps);
      R(g, x + 1, yy, 7, 1, clair);
      R(g, x, yy + 1, 1, 3, clair);
      R(g, x + 1, yy + 5, 7, 1, ombre);
      R(g, x + 8, yy + 2, 1, 3, ombre);
      R(g, x + 2, yy + 2, 2, 1, "#ffffff");
    });
  }),

  // ——— Les titres et les actions de la boutique et du marché. ———

  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une balance d'or, des pièces sur un plateau, un objet bleu sur l'autre.
  "action-marche": faire((g) => {
    R(g, 11, 3, 2, 17, O);
    R(g, 11, 3, 1, 17, y);
    poly(g, [[6, 22], [18, 22], [16, 19], [8, 19]], O);
    R(g, 8, 19, 8, 1, y);
    R(g, 6, 22, 12, 1, o);
    R(g, 2, 4, 20, 2, y);
    R(g, 2, 4, 20, 1, Y);
    R(g, 13, 5, 9, 1, O);
    rr(g, 10, 1, 4, 4, 1, y);
    R(g, 11, 2, 1, 1, Y);
    lig(g, 3, 6, 1, 14, S);
    lig(g, 6, 6, 8, 14, S);
    lig(g, 17, 6, 15, 14, S);
    lig(g, 20, 6, 22, 14, S);
    poly(g, [[1, 14], [9, 14], [7, 17], [3, 17]], O);
    poly(g, [[15, 14], [23, 14], [21, 17], [17, 17]], O);
    R(g, 1, 14, 8, 1, y);
    R(g, 15, 14, 8, 1, y);
    ell(g, 4, 12.5, 1.8, 1.8, y);
    ell(g, 6.5, 12.5, 1.8, 1.8, y);
    R(g, 3, 11, 1, 1, Y);
    R(g, 6, 11, 1, 1, Y);
    R(g, 5, 13, 1, 1, O);
    poly(g, [[16, 14], [19, 9], [22, 14]], B);
    lig(g, 17, 13, 19, 10, c);
    R(g, 20, 12, 1, 2, b);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : un miroir sur pied au cadre de bois, un Gaulois blond s'y regarde.
  "action-essayage": faire((g) => {
    R(g, 5, 19, 3, 4, m);
    R(g, 16, 19, 3, 4, m);
    rr(g, 4, 1, 16, 20, 4, M);
    rr(g, 5, 1, 13, 2, 1, N);
    R(g, 4, 5, 1, 12, N);
    R(g, 18, 5, 2, 12, m);
    rr(g, 6, 19, 12, 2, 1, m);
    rr(g, 6, 3, 12, 16, 3, k);
    rr(g, 7, 4, 10, 14, 2, "#a9c8fb");
    rr(g, 7, 4, 10, 4, 2, "#d6e6ff");
    poly(g, [[7, 18], [7, 15], [10, 13], [14, 13], [17, 15], [17, 18]], Rg);
    R(g, 11, 13, 2, 1, PEAU);
    R(g, 8, 15, 1, 3, p);
    ell(g, 12, 10, 2.6, 2.8, PEAU);
    R(g, 10, 7, 4, 2, y);
    R(g, 9, 8, 1, 4, y);
    R(g, 14, 8, 1, 4, O);
    R(g, 11, 10, 1, 1, k);
    R(g, 13, 10, 1, 1, k);
    lig(g, 14, 5, 16, 7, "#ffffff");
    lig(g, 8, 9, 8, 11, "#ffffff");
    R(g, 21, 2, 1, 3, Y);
    R(g, 20, 3, 3, 1, Y);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une étiquette de prix rouge au bout de sa ficelle, frappée d'une pièce d'or.
  "action-vendre": faire((g) => {
    lig(g, 6, 12, 2, 6, N);
    lig(g, 2, 6, 5, 2, N);
    lig(g, 5, 2, 9, 1, N);
    poly(g, [[1, 13], [8, 5], [22, 5], [22, 21], [8, 21]], Rg);
    poly(g, [[2, 13], [8, 6], [21, 6], [21, 7], [9, 7], [3, 13]], p);
    poly(g, [[4, 16], [8, 20], [21, 20], [21, 8], [22, 8], [22, 21], [8, 21]], r);
    ell(g, 6.5, 13.5, 2, 2, w);
    R(g, 6, 13, 1, 1, k);
    ell(g, 15, 13, 4.6, 4.6, o);
    ell(g, 15, 13, 3.8, 3.8, y);
    ell(g, 15.6, 13.6, 3, 3, O);
    ell(g, 14.6, 12.6, 2.8, 2.8, y);
    R(g, 13, 10, 2, 1, Y);
    R(g, 12, 11, 1, 2, Y);
    R(g, 15, 11, 1, 5, o);
    R(g, 14, 12, 3, 1, o);
    R(g, 14, 14, 3, 1, o);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une bulle qui demande, un point d'interrogation bleu, et la pièce offerte.
  "action-demander": faire((g) => {
    rr(g, 1, 1, 20, 16, 3, w);
    poly(g, [[5, 16], [11, 16], [4, 22]], w);
    R(g, 4, 1, 14, 1, "#ffffff");
    R(g, 4, 16, 14, 1, W);
    R(g, 20, 4, 1, 10, W);
    lig(g, 6, 19, 9, 17, W);
    g.drawImage(grille([".BBBBB.", "BBcccBB", "BB...BB", "....BBb", "...BBb.", "..BBb..", "..BB...", ".......", "..BB...", "..Bb..."], PAL), 7, 4);
    ell(g, 18.5, 18, 4.4, 4.4, o);
    ell(g, 18.5, 18, 3.6, 3.6, y);
    ell(g, 19, 18.6, 2.8, 2.8, O);
    ell(g, 18.2, 17.8, 2.6, 2.6, y);
    R(g, 17, 15, 2, 1, Y);
    R(g, 16, 16, 1, 2, Y);
    R(g, 18, 17, 1, 3, o);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : un panier d'osier garni, un casque bleu et une étoile d'or qui dépassent.
  "action-acheter": faire((g) => {
    lig(g, 4, 11, 5, 5, M, 2);
    lig(g, 5, 5, 9, 2, M, 2);
    lig(g, 9, 1, 14, 1, M, 2);
    lig(g, 14, 2, 18, 5, M, 2);
    lig(g, 18, 5, 19, 11, M, 2);
    lig(g, 5, 5, 9, 2, N);
    lig(g, 9, 1, 13, 1, N);
    poly(g, [[6, 12], [6, 8], [8, 6], [11, 6], [13, 8], [13, 12]], B);
    R(g, 7, 8, 1, 4, c);
    R(g, 8, 6, 3, 1, c);
    R(g, 12, 8, 1, 4, b);
    poly(g, etoile5(15.5, 9, 4, 1.8), y);
    R(g, 15, 7, 1, 2, Y);
    poly(g, [[2, 12], [22, 12], [19, 22], [5, 22]], N);
    for (let yy = 14; yy < 22; yy += 2) for (let x = 3 + ((yy / 2) % 2) * 2; x < 21; x += 4) R(g, x, yy, 2, 1, M);
    poly(g, [[17, 14], [21, 14], [19, 22], [16, 22]], M);
    R(g, 5, 21, 14, 1, m);
    R(g, 1, 11, 22, 2, M);
    R(g, 1, 11, 22, 1, "#f2cf9a");
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une pile de pièces d'or sous une flèche verte qui fait demi-tour : rendu au jeu.
  "action-revendre": faire((g) => {
    for (const yy of [20, 17, 14]) {
      ell(g, 10, yy, 8, 2.6, o);
      ell(g, 10, yy - 1, 8, 2.6, y);
      R(g, 5, yy - 2, 5, 1, Y);
      R(g, 13, yy, 3, 1, O);
    }
    R(g, 8, 13, 4, 1, O);
    poly(g, [[5, 5.5], [11, 1], [11, 4], [19, 4], [22, 7], [22, 13], [18, 13], [18, 8], [11, 8], [11, 10]], G);
    lig(g, 6, 5, 10, 2, h);
    R(g, 11, 4, 8, 1, h);
    R(g, 11, 7, 7, 1, vf);
    lig(g, 7, 6, 10, 8, vf);
    R(g, 21, 8, 1, 5, vf);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : un Gaulois en buste dans sa tunique bleue, et la coche verte : c'est porté.
  "action-porter": faire((g) => {
    poly(g, [[1, 22], [1, 17], [5, 13], [15, 13], [19, 17], [19, 22]], B);
    R(g, 1, 17, 2, 5, c);
    lig(g, 2, 16, 5, 13, c);
    R(g, 16, 17, 3, 5, b);
    poly(g, [[7, 13], [13, 13], [10, 17]], PEAU);
    lig(g, 7, 13, 10, 17, y);
    lig(g, 13, 13, 10, 17, O);
    ell(g, 10, 7.5, 4.6, 5, PEAU);
    R(g, 8, 12, 4, 1, PEAU_OMBRE);
    poly(g, [[5, 8], [6, 3], [10, 1], [14, 3], [15, 8], [13, 5], [10, 6], [7, 5]], y);
    R(g, 5, 7, 1, 4, y);
    R(g, 14, 7, 1, 4, O);
    lig(g, 7, 3, 10, 2, Y);
    R(g, 8, 8, 1, 2, k);
    R(g, 12, 8, 1, 2, k);
    R(g, 9, 11, 3, 1, PEAU_OMBRE);
    ell(g, 17.5, 16.5, 5.4, 5.4, vf);
    ell(g, 17.5, 16.5, 4.5, 4.5, G);
    lig(g, 14, 16, 16, 18, w, 2);
    lig(g, 17, 18, 20, 14, w, 2);
  }),
  // Dessinée par Claude Fable 5.2 (21 novembre 2026) : une page d'almanach à bandeau rouge et ses deux anneaux, une étoile d'or
  // dessus : la sélection de la semaine.
  "action-selection": faire((g) => {
    rr(g, 2, 3, 20, 19, 2, w);
    R(g, 3, 20, 18, 2, W);
    R(g, 20, 9, 2, 11, W);
    rr(g, 2, 3, 20, 6, 2, Rg);
    R(g, 2, 6, 20, 3, Rg);
    R(g, 4, 3, 16, 1, p);
    R(g, 2, 8, 20, 1, r);
    for (const x of [6, 16]) {
      R(g, x, 1, 2, 5, t);
      R(g, x, 1, 1, 5, "#ffffff");
      R(g, x, 5, 2, 1, s);
    }
    poly(g, etoile5(12, 15.2, 6.2, 2.7), (x, yy) => (x + yy > 28 ? O : y));
    lig(g, 12, 10, 11, 13, Y);
    R(g, 7, 13, 3, 1, Y);
  }),

  // ——— Les trois parties du clan, venues du QG (28 novembre 2026) ———

  // Le cor de l'appel (28 novembre 2026) : d'or, l'embouchure en bas à gauche, le pavillon en haut à droite, bagué, un
  // fanion rouge. Le Gaulois du membre le tient sur l'écran « Ensemble ».
  cor: faire((g) => {
    poly(g, [[8, 15], [13, 11], [14, 19], [11, 17], [9, 19]], Rg);
    R(g, 9, 15, 1, 3, p);
    poly(g, [[1, 18], [3, 22], [9, 19], [14, 15], [18, 10], [22, 6], [18, 1], [15, 6], [11, 10], [6, 14]], O);
    lig(g, 3, 18, 8, 15, y, 2);
    lig(g, 9, 14, 13, 11, y, 2);
    lig(g, 14, 10, 17, 5, y, 2);
    ell(g, 19.5, 4, 3.4, 3.4, y);
    ell(g, 19.5, 4, 2.1, 2.1, o);
    R(g, 18, 2, 1, 1, Y);
    lig(g, 6, 14, 9, 18, o, 2);
    lig(g, 11, 10, 14, 14, o, 2);
    R(g, 1, 18, 2, 4, M);
  }),
  // « Ensemble » : trois Gaulois côte à côte, deux derrière (blond en bleu, brun en rouge), un roux devant, cerné pour se détacher.
  ensemble: faire((g) => {
    for (const [cx, cheveux, tunique, ombre] of [
      [6, y, B, b],
      [18, M, Rg, r],
    ] as const) {
      rr(g, cx - 4, 12, 9, 10, 2, tunique);
      R(g, cx + 2, 14, 2, 8, ombre);
      ell(g, cx + 0.5, 8.5, 3.6, 3.6, PEAU);
      ell(g, cx + 0.5, 6.4, 3.8, 2.3, cheveux);
      R(g, cx - 1, 9, 1, 1, k);
      R(g, cx + 2, 9, 1, 1, k);
    }
    rr(g, 6, 14, 13, 9, 2, k);
    rr(g, 7, 15, 11, 8, 2, G);
    R(g, 14, 16, 3, 6, vf);
    R(g, 11, 15, 3, 2, y);
    ell(g, 12.5, 11, 4.7, 4.7, k);
    ell(g, 12.5, 11, 3.7, 3.7, PEAU);
    ell(g, 12.5, 8.6, 3.9, 2.3, ROUX);
    R(g, 10, 8, 2, 1, ROUX_CLAIR);
    R(g, 11, 11, 1, 1, k);
    R(g, 14, 11, 1, 1, k);
    R(g, 10, 13, 6, 1, ROUX);
    R(g, 11, 14, 4, 1, ROUX_OMBRE);
    R(g, 15, 12, 1, 2, PEAU_OMBRE);
  }),
  // « Pari » : deux piles de statères, l'une haute, l'autre basse, et le grand point d'interrogation du pronostic.
  pari: faire((g) => {
    const piece = (cx: number, cy: number): void => {
      ell(g, cx, cy + 1, 4.6, 2, o);
      ell(g, cx, cy, 4.6, 2, O);
      ell(g, cx, cy - 0.5, 3.2, 1.1, y);
    };
    for (const cy of [20, 17, 14, 11]) piece(6, cy);
    for (const cy of [20, 17]) piece(16, cy);
    R(g, 3, 10, 2, 1, Y);
    g.drawImage(grille(["..RRRR..", ".RRppRR.", "RR....RR", "......RR", ".....RR.", "....RR..", "...RR...", "...RR...", "........", "...RR...", "...RR..."], PAL), 14, 1);
  }),
  // « Conseil » : l'urne de bois et la tablette de vote, cochée de vert, qui entre dans sa fente.
  conseil: faire((g) => {
    rr(g, 3, 12, 18, 10, 1, M);
    R(g, 4, 13, 1, 8, N);
    R(g, 3, 16, 18, 1, m);
    R(g, 3, 20, 18, 1, m);
    R(g, 10, 17, 4, 3, O);
    R(g, 10, 17, 4, 1, y);
    R(g, 2, 10, 20, 3, N);
    R(g, 2, 10, 20, 1, "#f0c890");
    R(g, 7, 11, 10, 1, k);
    R(g, 8, 1, 8, 11, w);
    R(g, 8, 1, 8, 1, "#ffffff");
    R(g, 15, 2, 1, 9, W);
    lig(g, 9, 6, 11, 8, vf, 2);
    lig(g, 11, 8, 14, 3, vf, 2);
  }),
} as const;

export type NomDeGrandeIcone = keyof typeof GRANDES;
export const GRANDES_ICONES = Object.keys(GRANDES) as NomDeGrandeIcone[];

const DEJA = new Map<string, Planche>();
/** Une grande icône, sur 24 cases. Dessinée une fois. */
export function grandeIcone(nom: NomDeGrandeIcone): Planche {
  let p = DEJA.get(nom);
  if (!p) {
    p = GRANDES[nom]();
    DEJA.set(nom, p);
  }
  return p;
}

