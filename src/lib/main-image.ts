/**
 * L'image de la plus belle combinaison (« La main de Gaulois », phase 5, 28 novembre 2026), telle que le robot la poste sur
 * Discord (`main-discord.ts`), au style des images du robot (`duels-image.ts`, `achats-image.ts`) :
 * - en haut, l'en-tête serré : le badge, l'invite de « Mon Gaulois », la date à droite, puis le titre, « Jod bat le Dragon
 *   rouge », en Inter (un pseudo ne s'écrit jamais en onciale) ;
 * - au milieu, les cartes de la combinaison dans leurs vitrines, du cadre de leur rareté, l'objet dessiné en cases entières,
 *   son nom et sa rareté en toutes lettres dessous ;
 * - en bas, une rangée de chiffres : la combinaison, son score, la manche où elle a été posée, et les manches du duel.
 * 1 200 × 762 : 1,57 fois plus large que haute, comme les autres images du robot, que Discord montre dans 550 × 350.
 */
import { COULEURS_RARETE, placeDansLaVitrine, renderAchatsCard, vitrine, type AchatsCard, type Boite, type DessinPose } from "./achats-image";
import { dateLongue, heureEnMots } from "./achats-discord";
import { nomSurLImage } from "./duels-image";
import { fmtInt } from "./format";
import { CARD_COLORS as C, MARGIN, fitted, kpiParts, promptParts, type CardRect, type CardText, type GazetteFonts, type Measure } from "./gazette-image";
import { vignetteDeLObjet } from "./gaulois";
import { SANS_PSEUDO } from "./duels-discord";
import { nomDeLaCombinaisonDe, rareteEnMots, titreApresLeVerbe, type VictoireSurLeBoss } from "./main-discord";

export const WIDTH = 1200;
export const HEIGHT = 762;
const BADGE = { x: MARGIN, y: 18, size: 84 } as const;
const TETE_X = BADGE.x + BADGE.size + 24;
const LIGNES = { tribar: 18, invite: 46, titre: 96 } as const;
/** La rangée des cartes : son haut, la hauteur d'une vitrine, l'écart entre deux, la plus grande vitrine. */
const CARTES = { y: 140, hauteur: 300, ecart: 20, largeurMax: 200, maxEchelle: 8 } as const;
const RANGEE_Y = 600;
const RANGEE_HAUTEUR = 120;

export type MainCard = AchatsCard;

/** Le titre : « Jod bat le Dragon rouge » ; les manches sont dans la rangée du bas. */
export const titreSurLImage = (v: Pick<VictoireSurLeBoss, "vainqueur" | "titre">, draws?: (char: string) => boolean): string =>
  `${nomSurLImage(v.vainqueur, draws) ?? SANS_PSEUDO} bat ${titreApresLeVerbe(v.titre)}`;
export const dateDeLaVictoire = (le: string): string => `Le ${dateLongue(le)} à ${heureEnMots(le)}`;

/** Quoi écrire et où, à partir de la victoire seule : se teste sans police. */
export function mainCard(v: VictoireSurLeBoss, measure: Measure, draws?: (char: string) => boolean): MainCard {
  const prompt = promptParts("/village", TETE_X, LIGNES.invite, 21, measure);
  const rects: CardRect[] = [...[C.BLUE, C.WHITE, C.RED].map((color, i) => ({ x: TETE_X + i * 33, y: LIGNES.tribar, width: 30, height: 5, radius: 0, color })), ...prompt.rects];
  const texts: CardText[] = [...prompt.texts];
  const finInvite = Math.max(...prompt.rects.map((r) => r.x + r.width));
  texts.push({ ...fitted(dateDeLaVictoire(v.le), "body", 22, 15, WIDTH - MARGIN - finInvite - 24, measure), x: WIDTH - MARGIN, y: LIGNES.invite, font: "body", color: C.MUTED, anchor: "end" });
  texts.push({ ...fitted(titreSurLImage(v, draws), "strong", 46, 22, WIDTH - MARGIN - TETE_X, measure), x: TETE_X, y: LIGNES.titre, font: "strong", color: C.WHITE });

  // Les cartes, centrées : de 1 à 6, chacune dans sa vitrine.
  const n = v.belle.cartes.length, place = WIDTH - 2 * MARGIN;
  const largeur = Math.min(CARTES.largeurMax, Math.floor((place - (n - 1) * CARTES.ecart) / n));
  const x0 = MARGIN + Math.round((place - (n * largeur + (n - 1) * CARTES.ecart)) / 2);
  const dessins: DessinPose[] = [];
  v.belle.cartes.forEach((c, i) => {
    const boite: Boite = { x: x0 + i * (largeur + CARTES.ecart), y: CARTES.y, width: largeur, height: CARTES.hauteur };
    rects.push(c.rarete ? vitrine(boite, c.rarete) : { ...boite, radius: 0, color: C.SURFACE, to: C.SURFACE_2, stroke: C.LINE_STRONG, cut: 18 });
    const dessin = placeDansLaVitrine(vignetteDeLObjet(c.emplacement, c.objet), boite, CARTES.maxEchelle);
    if (dessin) dessins.push(dessin);
    const cx = boite.x + boite.width / 2;
    texts.push({ ...fitted(c.nom, "strong", 26, 16, largeur, measure), x: cx, y: CARTES.y + CARTES.hauteur + 38, font: "strong", color: C.WHITE, anchor: "middle" });
    // La rareté en toutes lettres : la couleur du cadre ne la dit pas seule.
    texts.push({ ...fitted(rareteEnMots(c), "body", 22, 15, largeur, measure), x: cx, y: CARTES.y + CARTES.hauteur + 70, font: "body", color: c.rarete ? COULEURS_RARETE[c.rarete].texte : C.MUTED, anchor: "middle" });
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
