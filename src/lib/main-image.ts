/**
 * L'image de la plus belle combinaison (« La main de Gaulois », phase 5, 28 novembre 2026), telle que le robot la poste sur
 * Discord (`main-discord.ts`), au style des images du robot (`duels-image.ts`, `achats-image.ts`) :
 * - en haut, l'en-tête serré : le badge, l'invite de « Mon Gaulois », la date à droite, puis le titre, « Jod bat le Dragon
 *   rouge », en Inter (un pseudo ne s'écrit jamais en onciale) ;
 * - au milieu, les cartes de la combinaison dans leurs vitrines, du cadre de leur rareté, l'objet dessiné en cases entières,
 *   son nom et sa rareté en toutes lettres dessous ;
 * - en bas, une rangée de chiffres : la combinaison, son score, la manche où elle a été posée, et les manches du duel.
 * 1 200 × 762 : 1,57 fois plus large que haute, comme les autres images du robot, que Discord montre dans 550 × 350.
 *
 * Depuis le 30 novembre 2026, le robot poste d'abord un GIF (`main-film.ts`) ; cette image part quand le film ne se fait pas.
 * Le GIF garde le même en-tête (`enTeteDuFilm`), à la largeur des plans de la cinématique, avec les manches dans le titre.
 */
import { COULEURS_RARETE, placeDansLaVitrine, renderAchatsCard, vitrine, type AchatsCard, type Boite, type DessinPose } from "./achats-image";
import { dateLongue, heureEnMots } from "./achats-discord";
import { nomSurLImage } from "./duels-image";
import { fmtInt } from "./format";
import { CARD_COLORS as C, MARGIN, fitted, fittedLines, kpiParts, promptParts, type CardRect, type CardText, type GazetteFonts, type Measure } from "./gazette-image";
import { vignetteDeLObjet } from "./gaulois";
import { SANS_PSEUDO, enManches } from "./duels-discord";
import { LARGEUR_DU_PLAN } from "./village/cinematique-du-duel";
import { HAUTEUR_DE_L_EN_TETE_DU_FILM } from "./main-film";
import { nomDeLaCombinaisonDe, rareteEnMots, titreApresLeVerbe, type VictoireSurLeBoss } from "./main-discord";

export const WIDTH = 1200;
export const HEIGHT = 762;
const BADGE = { x: MARGIN, y: 18, size: 84 } as const;
const TETE_X = BADGE.x + BADGE.size + 24;
const LIGNES = { tribar: 18, invite: 46, titre: 96 } as const;
/** La rangée des cartes : son haut, la hauteur d'une vitrine, l'écart entre deux, la plus grande vitrine. */
const CARTES = { y: 140, hauteur: 300, ecart: 20, largeurMax: 200, maxEchelle: 8 } as const;
/**
 * Le nom d'une carte, sous sa vitrine : une ligne, de 26 à 16 pixels ; sinon deux, de 24 à 16, 28 pixels l'une sous l'autre. Il
 * peut déborder de sa vitrine d'un quart de l'écart de chaque côté : deux noms voisins restent à un demi-écart l'un de l'autre.
 */
const NOM = { y: CARTES.y + CARTES.hauteur + 38, taille: 26, deuxLignes: 24, min: 16, interligne: 28, debord: CARTES.ecart / 4 } as const;
const RANGEE_Y = 600;
const RANGEE_HAUTEUR = 120;

export type MainCard = AchatsCard;

/** Le titre : « Jod bat le Dragon rouge » ; les manches sont dans la rangée du bas. */
export const titreSurLImage = (v: Pick<VictoireSurLeBoss, "vainqueur" | "titre">, draws?: (char: string) => boolean): string =>
  `${nomSurLImage(v.vainqueur, draws) ?? SANS_PSEUDO} bat ${titreApresLeVerbe(v.titre)}`;
export const dateDeLaVictoire = (le: string): string => `Le ${dateLongue(le)} à ${heureEnMots(le)}`;

/** L'en-tête : le badge, l'invite de « Mon Gaulois », la date à droite, puis le titre, sur une image de cette largeur. */
function enTete(v: Pick<VictoireSurLeBoss, "le">, largeur: number, titre: string, measure: Measure): { rects: CardRect[]; texts: CardText[] } {
  const prompt = promptParts("/village", TETE_X, LIGNES.invite, 21, measure);
  const rects: CardRect[] = [...[C.BLUE, C.WHITE, C.RED].map((color, i) => ({ x: TETE_X + i * 33, y: LIGNES.tribar, width: 30, height: 5, radius: 0, color })), ...prompt.rects];
  const texts: CardText[] = [...prompt.texts];
  const finInvite = Math.max(...prompt.rects.map((r) => r.x + r.width));
  texts.push({ ...fitted(dateDeLaVictoire(v.le), "body", 22, 15, largeur - MARGIN - finInvite - 24, measure), x: largeur - MARGIN, y: LIGNES.invite, font: "body", color: C.MUTED, anchor: "end" });
  texts.push({ ...fitted(titre, "strong", 46, 22, largeur - MARGIN - TETE_X, measure), x: TETE_X, y: LIGNES.titre, font: "strong", color: C.WHITE });
  return { rects, texts };
}

/** Le titre du GIF : « Jod bat le Dragon rouge en 9 manches » (le GIF n'a pas de rangée de chiffres). */
export const titreDuFilm = (v: Pick<VictoireSurLeBoss, "vainqueur" | "titre" | "manches">, draws?: (char: string) => boolean): string =>
  `${titreSurLImage(v, draws)} ${enManches(v.manches)}`;
/** L'en-tête du GIF de l'annonce (`main-film.ts`), seul, à la largeur des plans : sans cartes ni chiffres. */
export function enTeteDuFilm(v: VictoireSurLeBoss, measure: Measure, draws?: (char: string) => boolean): MainCard {
  const { rects, texts } = enTete(v, LARGEUR_DU_PLAN, titreDuFilm(v, draws), measure);
  return { width: LARGEUR_DU_PLAN, height: HAUTEUR_DE_L_EN_TETE_DU_FILM, rects, texts, logo: BADGE, dessins: [] };
}

/** Quoi écrire et où, à partir de la victoire seule : se teste sans police. */
export function mainCard(v: VictoireSurLeBoss, measure: Measure, draws?: (char: string) => boolean): MainCard {
  const { rects, texts } = enTete(v, WIDTH, titreSurLImage(v, draws), measure);

  // Les cartes, centrées : de 1 à 6, chacune dans sa vitrine.
  const n = v.belle.cartes.length, place = WIDTH - 2 * MARGIN;
  const largeur = Math.min(CARTES.largeurMax, Math.floor((place - (n - 1) * CARTES.ecart) / n));
  const x0 = MARGIN + Math.round((place - (n * largeur + (n - 1) * CARTES.ecart)) / 2);
  const dessins: DessinPose[] = [];
  const noms = v.belle.cartes.map((c) => fittedLines(c.nom, "strong", NOM.taille, NOM.min, largeur + 2 * NOM.debord, measure, NOM.deuxLignes));
  // Un nom sur deux lignes descend la rareté de toute la rangée : elles restent alignées.
  const decalage = noms.some((l) => l.length > 1) ? NOM.interligne : 0;
  v.belle.cartes.forEach((c, i) => {
    const boite: Boite = { x: x0 + i * (largeur + CARTES.ecart), y: CARTES.y, width: largeur, height: CARTES.hauteur };
    rects.push(c.rarete ? vitrine(boite, c.rarete) : { ...boite, radius: 0, color: C.SURFACE, to: C.SURFACE_2, stroke: C.LINE_STRONG, cut: 18 });
    const dessin = placeDansLaVitrine(vignetteDeLObjet(c.emplacement, c.objet), boite, CARTES.maxEchelle);
    if (dessin) dessins.push(dessin);
    const cx = boite.x + boite.width / 2;
    for (const [j, l] of noms[i]!.entries()) texts.push({ ...l, x: cx, y: NOM.y + j * NOM.interligne, font: "strong", color: C.WHITE, anchor: "middle" });
    // La rareté en toutes lettres : la couleur du cadre ne la dit pas seule.
    texts.push({ ...fitted(rareteEnMots(c), "body", 22, 15, largeur, measure), x: cx, y: NOM.y + 32 + decalage, font: "body", color: c.rarete ? COULEURS_RARETE[c.rarete].texte : C.MUTED, anchor: "middle" });
  });

  // La rangée du bas : la combinaison et son score, la manche, les manches du duel.
  const colonnes = [
    { label: "Plus belle combinaison", value: nomDeLaCombinaisonDe(v), x: MARGIN, width: 520 },
    { label: "Score", value: fmtInt(v.belle.score), x: MARGIN + 560, width: 200 },
    { label: "À la manche", value: fmtInt(v.belle.manche), x: MARGIN + 800, width: 150 },
    { label: v.manches > 1 ? "Manches" : "Manche", value: fmtInt(v.manches), x: MARGIN + 990, width: 138 },
  ];
  for (const col of colonnes) {
    const k = kpiParts([{ label: col.label, value: col.value }], { x: col.x, width: col.width, y: RANGEE_Y, valueSize: col.label === "Plus belle combinaison" ? 44 : 56 }, measure);
    rects.push(...k.rects.map((r) => ({ ...r, height: Math.min(r.height, RANGEE_HAUTEUR) })));
    texts.push(...k.texts);
  }
  return { width: WIDTH, height: HEIGHT, rects, texts, logo: BADGE, dessins };
}

export const renderMainCard = (card: MainCard, fonts: GazetteFonts, root: string): Promise<Buffer> => renderAchatsCard(card, fonts, root);
