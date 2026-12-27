/**
 * L'image d'une annonce du marché des Gaulois (`marche-discord.ts`, 19 novembre 2026) : le nom du membre en titre, puis
 * chaque objet qu'il vend ou qu'il cherche, dessiné en pixels dans sa vitrine bordée de la couleur de sa rareté, avec son
 * nom, sa rareté en toutes lettres, le prix d'une offre (pas celui d'une demande, voir `marche-discord.ts`), et le prix de la
 * boutique. Même dessin que l'image des
 * achats (`achats-image.ts`), dont elle reprend la vitrine, les carrés du rang et l'ombre.
 *
 * Un objet seul (27 décembre 2026, demande du pilote, aperçu validé) : la table prend la couleur de sa rareté, celle des boosters
 * (`boosters-objets.ts`), quadrillage gardé ; à droite, sa carte du jeu (`carte-image.ts`), au lieu du petit dessin dans sa vitrine ; le statère à
 * côté du prix, et dessous, si c'est vrai, de combien il est moins cher que le prix de référence de sa rareté (`moinsCher`).
 *
 * 1 200 × 660 : 1,82 fois plus large que haut, au-dessus des 1,55 qu'il faut pour que Discord la montre en grand.
 */
import sharp from "sharp";
import { peindreLaCarte, tailleDeLaCarte, type ObjetEnCarte } from "./carte-image";
import { NOMS_EMPLACEMENTS, RARETES_DES_OBJETS as RARETES, vignetteDeLObjet } from "./gaulois";
import { COULEURS_RARETE, INTERLIGNE_DU_NOM, NOM_SUR_DEUX_LIGNES, RANGEE, SEULE, carresDuRang, lignesDuNom, nomSurLImage, ombreDuDessin, placeDansLaVitrine, renderAchatsCard, vitrine, type AchatsCard, type Boite, type DessinPose } from "./achats-image";
import { dateLongue, heureEnMots } from "./achats-discord";
import { casesDuStatere } from "../../supabase/functions/code-discord/statere";
import { FONDS_DES_RARETES } from "./boosters-objets";
import { annonceDuMarcheEnMots, moinsCher, STATERES_DU_CLAN, type AnnonceDuMarche, type ImageDuMarche } from "./marche-discord";
import { fmtInt } from "./format";
import { CARD_COLORS as C, fitted, kpiParts, LOGO, MARGIN, pageFoot, pageHead, type CardRect, type CardText, type FondDeTable, type GazetteFonts, type Measure } from "./gazette-image";
import { shownAddress } from "./salon-discord";

const WIDTH = 1200;
const HEIGHT = 660;
const TOP = 240;
const BOTTOM = HEIGHT - 70;

/** Le fond de chaque rareté : celui des boosters, sauf le commun, en ardoise, que son bleu confondait avec le peu commun. */
export const FONDS_DU_MARCHE: Readonly<Record<AnnonceDuMarche["rarete"], FondDeTable>> = { ...FONDS_DES_RARETES, commun: { haut: "#4F5B70", bas: "#222A38", halo: "#8291AB" } };
/** L'écriture sur ces fonds : lisible sur le plus clair d'entre eux. */
export const ECRITURE_DU_MARCHE = "#F4F1FF";
/** La carte du jeu à droite d'un objet seul : six pixels par case, sur toute la hauteur. */
const CASE = 6;
const PLACE_DE_LA_CARTE = { x: WIDTH - MARGIN - tailleDeLaCarte(CASE).width, y: (HEIGHT - tailleDeLaCarte(CASE).height) / 2, case: CASE } as const;
export interface CartePosee {
  objet: ObjetEnCarte;
  x: number;
  y: number;
  /** Les pixels d'une case. */
  case: number;
}
export interface MarcheCard extends AchatsCard {
  /** La carte de l'objet, telle que « Mon Gaulois » la montre (`carte-image.ts`) ; une image de plusieurs objets n'en a pas. */
  carte?: CartePosee;
}
/** L'étiquette de la bonne affaire. */
export const ETIQUETTE = { fond: "#FFC61A", texte: "#1B1300", hauteur: 44 } as const;
/** Le statère à côté du prix, en cases de trois pixels. */
const PIECE = { cases: 24, echelle: 3, ecart: 20 } as const;

/** « Légendaire, tête ». */
const rareteEtPlace = (a: AnnonceDuMarche) => `${RARETES[a.rarete].nom}, ${NOMS_EMPLACEMENTS[a.emplacement].toLocaleLowerCase("fr")}`;

/** Le prix sur l'image : « 1 800 statères ». */
const enStateres = (n: number) => `${fmtInt(n)} ${n > 1 ? "statères" : "statère"}`;

/** Le prix de référence, en court, sous le prix : « Référence : 2 500 » (le prix de la rareté ; la boutique est retirée depuis le 30 novembre 2026). */
export function referenceEnCourt(a: Pick<AnnonceDuMarche, "prixBoutique" | "enRayon">): string {
  return a.prixBoutique === null ? "Référence pas connue" : `Référence : ${fmtInt(a.prixBoutique)}`;
}

/** La période de l'en-tête : « Le 19 novembre 2026 à 20 h 10 », « …, de 20 h 10 à 21 h ». */
export function periodeDuMarche(annonces: readonly Pick<AnnonceDuMarche, "le">[]): string {
  const premier = annonces[0]!;
  const dernier = annonces.at(-1)!;
  if (dateLongue(premier.le) !== dateLongue(dernier.le)) return `Du ${dateLongue(premier.le)}, ${heureEnMots(premier.le)}, au ${dateLongue(dernier.le)}, ${heureEnMots(dernier.le)}`;
  const debut = heureEnMots(premier.le);
  const fin = heureEnMots(dernier.le);
  return debut === fin ? `Le ${dateLongue(premier.le)} à ${debut}` : `Le ${dateLongue(premier.le)}, de ${debut} à ${fin}`;
}

/** L'accroche, sous le titre : « Vend au marché », « Cherche 2 objets au marché ». */
export function accrocheDuMarche(image: ImageDuMarche): string {
  const n = image.annonces.length;
  const verbe = image.sorte === "offre" ? "Vend" : "Cherche";
  return n >= 2 ? `${verbe} ${n} objets au marché` : `${verbe} au marché`;
}

/** Le prix d'une offre : le chiffre, le statère à côté, et dessous l'étiquette de la bonne affaire, quand c'en est une. */
function prixEnStateres(a: AnnonceDuMarche, { x, y, width }: { x: number; y: number; width: number }, measure: Measure) {
  const cote = PIECE.cases * PIECE.echelle;
  const { rects, texts, bottom } = kpiParts([{ label: "Prix", value: enStateres(a.prix) }], { x, y, width: width - cote - PIECE.ecart, valueSize: 56, minValueSize: 30 }, measure);
  const prix = texts.at(-1)!;
  const piece: DessinPose = {
    decor: { largeur: PIECE.cases, hauteur: PIECE.cases, cases: casesDuStatere(PIECE.cases) },
    x: Math.round(prix.x + measure(prix.text, prix.font, prix.size) + PIECE.ecart),
    y: Math.round(prix.y - prix.size * 0.36 - cote / 2),
    echelle: PIECE.echelle,
  };
  const moins = moinsCher(a);
  if (moins === null || a.prixBoutique === null) return { rects, texts, piece, bottom: Math.max(bottom, piece.y + cote) };
  const haut = prix.y + 28;
  const mot = `${moins} % moins cher`;
  const large = Math.ceil(measure(mot, "strong", 28)) + 32;
  const suite = prix.x + large + 16;
  return {
    rects: [...rects, { x: prix.x, y: haut, width: large, height: ETIQUETTE.hauteur, radius: 6, color: ETIQUETTE.fond }],
    texts: [
      ...texts,
      { text: mot, x: prix.x + 16, y: haut + 32, size: 28, font: "strong" as const, color: ETIQUETTE.texte },
      { ...fitted(`que le prix de référence, ${fmtInt(a.prixBoutique)}`, "body", 24, 15, x + width - suite, measure), x: suite, y: haut + 31, font: "body" as const, color: C.MUTED },
    ],
    piece,
    bottom: haut + ETIQUETTE.hauteur,
  };
}

/** Quoi écrire et où : se teste sans police. `draws` : la police sait-elle dessiner ce caractère ? */
export function marcheCard(image: ImageDuMarche, siteUrl: string, measure: Measure, draws?: (char: string) => boolean): MarcheCard {
  const { annonces } = image;
  const n = annonces.length;
  // Un objet seul : le nom du membre s'arrête avant la carte, plus petit s'il est long, jamais dessous.
  const pris = n === 1 ? WIDTH - MARGIN - PLACE_DE_LA_CARTE.x + SEULE.gap : 0;
  const head = pageHead({ path: "/village", title: nomSurLImage(image, draws), name: true, titleMin: n === 1 ? 14 : 22, kicker: accrocheDuMarche(image), period: periodeDuMarche(annonces) }, measure, pris);
  const rects: CardRect[] = [...head.rects];
  const texts: CardText[] = [...head.texts];
  const dessins: DessinPose[] = [];
  const top = Math.max(TOP, head.bottom + 8);
  let fond: FondDeTable | undefined;

  let carte: CartePosee | undefined;
  if (n === 1) {
    const a = annonces[0]!;
    fond = FONDS_DU_MARCHE[a.rarete];
    carte = { objet: { emplacement: a.emplacement, objet: a.objet, nom: a.nomObjet, rarete: a.rarete }, ...PLACE_DE_LA_CARTE };
    const width = carte.x - SEULE.gap - MARGIN;
    const blocs = (y: number, ecart: number) => {
      const nom = kpiParts([{ label: "Objet", value: a.nomObjet, hint: { text: rareteEtPlace(a), color: COULEURS_RARETE[a.rarete].texte, strong: true } }], { x: MARGIN, y, width, valueSize: 64, minValueSize: 32, wrapSize: NOM_SUR_DEUX_LIGNES }, measure);
      // Une offre : son prix, et la bonne affaire dessous. Une demande : le prix de référence seul, son prix se lit au marché.
      const prix =
        image.sorte === "offre"
          ? prixEnStateres(a, { x: MARGIN, y: nom.bottom + ecart, width }, measure)
          : kpiParts([{ label: "Prix de référence", value: a.prixBoutique === null ? "Pas connu" : enStateres(a.prixBoutique), hint: { text: "Le prix proposé se lit au marché" } }], { x: MARGIN, y: nom.bottom + ecart, width, valueSize: 56, minValueSize: 30 }, measure);
      return { nom, prix };
    };
    const reste = Math.max(0, BOTTOM - blocs(top, 26).prix.bottom);
    const { nom, prix } = blocs(top + Math.round(reste / 4), 26 + Math.round(reste / 2));
    rects.push(...nom.rects, ...prix.rects);
    texts.push(...nom.texts, ...prix.texts);
    if ("piece" in prix) dessins.push(prix.piece);
  } else {
    const width = (WIDTH - 2 * MARGIN - (n - 1) * RANGEE.gap) / n;
    // Un nom trop long passe sur deux lignes, et descend le prix et la boutique de toute la rangée, alignés (`achats-image.ts`).
    const noms = annonces.map((a) => lignesDuNom(a.nomObjet, Math.floor(width), measure));
    const decalage = noms.some((l) => l.length > 1) ? INTERLIGNE_DU_NOM : 0;
    annonces.forEach((a, i) => {
      const boite: Boite = { x: Math.round(MARGIN + i * (width + RANGEE.gap)), y: top, width: Math.floor(width), height: RANGEE.height };
      rects.push(vitrine(boite, a.rarete));
      rects.push(...carresDuRang(boite, a.rarete, 12));
      const dessin = placeDansLaVitrine(vignetteDeLObjet(a.emplacement, a.objet), boite, RANGEE.maxScale);
      if (dessin) {
        rects.push(ombreDuDessin(dessin, boite));
        dessins.push(dessin);
      }
      for (const [j, l] of noms[i]!.entries()) texts.push({ ...l, x: boite.x, y: boite.y + boite.height + 40 + j * INTERLIGNE_DU_NOM, font: "strong", color: C.WHITE });
      const lignes: { text: string; font: CardText["font"]; size: number; min: number; color: string; y: number }[] = [
        { text: image.sorte === "offre" ? enStateres(a.prix) : "Cherché au marché", font: "strong", size: 24, min: 15, color: COULEURS_RARETE[a.rarete].texte, y: boite.y + boite.height + 72 + decalage },
        { text: referenceEnCourt(a), font: "body", size: 21, min: 15, color: C.MUTED, y: boite.y + boite.height + 102 + decalage },
      ];
      for (const l of lignes) texts.push({ ...fitted(l.text, l.font, l.size, l.min, boite.width, measure), x: boite.x, y: l.y, font: l.font, color: l.color });
    });
  }

  // La carte d'un objet seul prend toute la hauteur : l'origine des statères, à droite du pied, reste dans la description.
  texts.push(...pageFoot(shownAddress(siteUrl, "/village"), STATERES_DU_CLAN, HEIGHT - 24, measure).texts.filter((t) => !carte || t.anchor !== "end"));
  // Sur une couleur, tout s'écrit en clair, sans la lueur bleue ; l'étiquette garde son encre, le pavé de l'invite son rouge.
  const ecrits = fond ? texts.map((t): CardText => ({ ...t, glow: false, color: t.color === C.WHITE || t.color === ETIQUETTE.texte ? t.color : ECRITURE_DU_MARCHE })) : texts;
  return { width: WIDTH, height: HEIGHT, rects, texts: ecrits, logo: LOGO, dessins, ...(fond ? { fond } : {}), ...(carte ? { carte } : {}) };
}

/** Ce que l'image dit, pour un lecteur d'écran : Discord le lit comme description du fichier. */
export const marcheImageAlt = (image: ImageDuMarche): string => annonceDuMarcheEnMots(image).join(" ").slice(0, 1024);

/** Dessine l'image en PNG : la carte du jeu et son ombre, ou chaque objet dans sa vitrine. */
export async function renderMarcheCard(card: MarcheCard, fonts: GazetteFonts, root: string): Promise<Buffer> {
  const { carte } = card;
  if (!carte) return renderAchatsCard(card, fonts, root);
  const { width, height } = tailleDeLaCarte(carte.case);
  const ombre = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${card.width}" height="${card.height}"><defs><filter id="ombre" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="12"/></filter></defs>` +
      `<rect x="${carte.x}" y="${carte.y + 14}" width="${width}" height="${height}" rx="21" fill="#000" opacity="0.5" filter="url(#ombre)"/></svg>`,
  );
  const [table, objet] = await Promise.all([renderAchatsCard(card, fonts, root), peindreLaCarte(carte.objet, carte.case, fonts)]);
  return sharp(table).composite([{ input: ombre }, { input: objet, left: carte.x, top: carte.y }]).png({ compressionLevel: 9 }).toBuffer();
}
