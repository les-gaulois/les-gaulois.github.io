/**
 * L'image des achats d'un Gaulois au village, pour le salon des achats (`achats-discord.ts`) : son nom en titre, puis chaque
 * objet reçu sur sa carte du site, debout (`cartes-robot.ts`), avec son nom, sa rareté en toutes lettres et son icône (la
 * couleur ne la dit pas seule), d'où il vient et son heure. Derrière chaque carte, le fond prend la couleur de sa rareté
 * (27 décembre 2026, demande du pilote, maquette B choisie, sans rayons) ; avant, des vitrines sur le fond marine.
 *
 * Un objet seul : sa carte à droite, son nom, sa rareté et son origine à gauche, en chiffres clés. Deux : leurs mots à côté
 * de chaque carte. Trois ou quatre : les cartes côte à côte, tout est écrit dessus. Une bannière a une carte plus large, tant
 * que la rangée le permet. L'objet vient de `vignetteDeLAchat`, chaque case un carré d'un nombre entier de pixels, sans lissage.
 *
 * 1 200 × 700 : 1,71 fois plus large que haut, au-dessus des 1,55 qu'il faut pour que Discord la montre en grand.
 * Les vitrines, le rang en carrés et l'ombre (`vitrine`, `carresDuRang`, `ombreDuDessin`) servent encore aux images du marché,
 * du duel et du casino.
 */
import sharp, { type OverlayOptions } from "sharp";
import type { Decor } from "./village/decor";
import { annonceEnMots, BANNIERE, CARTE, choseDe, dateLongue, FAMILIER, heureEnMots, MODELE, nouveautes, origineDe, reserveDe, type AchatDuVillage, type AnnonceDesAchats, type ChoseRecue } from "./achats-discord";
import { RARETES_DES_OBJETS as RARETES, type RareteDObjet as Rarete, type Vignette } from "./gaulois";
import { CARTE_ROBOT, peindreLaCarte, placerSurLaCarte, type CarteDuRobot } from "./cartes-robot";
import { iconeDeRarete } from "./jeu/icones-de-rarete";
import { rareteDeLaCarte, tonsDe } from "./jeu/carte-du-cosmetique";
import { cleDeLObjet, cleDuFamilier, cleDuModele } from "./village/fonds-objets";
import { CARD_COLORS as C, cardSvg, fitted, fittedLines, kpiParts, LOGO, MARGIN, pageFoot, pageHead, renderGazetteCard, type ArretDeCouleur, type CardRect, type CardText, type GazetteCard, type GazetteFonts, type Measure } from "./gazette-image";
import { shownAddress } from "./salon-discord";

/** Un dessin posé sur l'image : ses cases, le coin haut gauche en pixels, le côté d'une case. */
export interface DessinPose {
  decor: Decor;
  x: number;
  y: number;
  echelle: number;
}

/** Les pixels d'un dessin : rouge, vert, bleu, opacité, chaque case un carré plein, sans lissage. */
export function pixelsDuDessin({ decor, echelle }: DessinPose): { data: Buffer; width: number; height: number } {
  const width = decor.largeur * echelle;
  const height = decor.hauteur * echelle;
  const data = Buffer.alloc(width * height * 4);
  for (let row = 0; row < decor.hauteur; row++) {
    for (let column = 0; column < decor.largeur; column++) {
      const color = decor.cases[row * decor.largeur + column];
      if (!color || !/^#[0-9a-f]{6}$/i.test(color)) continue;
      const r = parseInt(color.slice(1, 3), 16);
      const g = parseInt(color.slice(3, 5), 16);
      const b = parseInt(color.slice(5, 7), 16);
      for (let dy = 0; dy < echelle; dy++) {
        let at = ((row * echelle + dy) * width + column * echelle) * 4;
        for (let dx = 0; dx < echelle; dx++) {
          data[at++] = r;
          data[at++] = g;
          data[at++] = b;
          data[at++] = 255;
        }
      }
    }
  }
  return { data, width, height };
}

const WIDTH = 1200;
const HEIGHT = 700;
/** Le haut des cartes, sous l'en-tête. */
const TOP = 236;
/** La vitrine d'un objet seul, à droite. */
export const SEULE = { width: 420, gap: 32, maxScale: 10 } as const;
/** Les vitrines côte à côte : l'écart, leur hauteur, la plus grande case. */
export const RANGEE = { gap: 24, height: 232, maxScale: 8 } as const;
/** La taille d'où part le nom d'un objet seul qui passe sur deux lignes : la plus grande où les plus larges du catalogue tiennent. */
export const NOM_SUR_DEUX_LIGNES = 44;
/** Le jour autour du dessin, dans sa vitrine. */
const MARGE_VITRINE = 24;
/** Le coin coupé d'une vitrine, comme une scène du site. */
const COUPE = 18;

/** Les jetons de rareté du site (`--rarete-…`) : le bord de la vitrine, et le texte clair, lisible sur l'encre du fond. */
export const COULEURS_RARETE: Readonly<Record<Rarete, { bord: string; texte: string }>> = {
  commun: { bord: "#4AA3FF", texte: "#B5D8FF" },
  "peu-commun": { bord: "#3A4FE8", texte: "#BCC5FF" },
  epique: { bord: "#9B4DFF", texte: "#DCBCFF" },
  mystique: { bord: "#FF2E4A", texte: "#FFB5BD" },
  legendaire: { bord: "#F2B632", texte: "#FFDD80" },
  saison: { bord: "#F2B632", texte: "#FFDD80" },
  divin: { bord: "#19D3C5", texte: "#C4FFF7" },
};

export interface AchatsCard extends GazetteCard {
  /** Les objets posés sur l'image, dans l'ordre des achats. */
  dessins: DessinPose[];
  /** Les cartes des cosmétiques, sous leurs objets, dans le même ordre. */
  cartes?: CarteDuRobot[];
  /** Ce qui est écrit sur les cartes, par-dessus tout. */
  ecrits?: CardText[];
}

/** Une vitrine : son rectangle, en pixels. */
export interface Boite {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Le jour de Paris d'une heure : deux achats du même jour s'écrivent avec une seule date. */
const memeJour = (achats: readonly AchatDuVillage[]) => new Set(achats.map((a) => dateLongue(a.le))).size === 1;

/** La période de l'en-tête : « Le 14 novembre 2026 à 23 h 15 », « …, de 22 h 10 à 23 h 15 », ou « Du …, …, au …, … ». */
export function periodeDesAchats(achats: readonly AchatDuVillage[]): string {
  const premier = achats[0]!;
  const dernier = achats.at(-1)!;
  if (!memeJour(achats)) return `Du ${dateLongue(premier.le)}, ${heureEnMots(premier.le)}, au ${dateLongue(dernier.le)}, ${heureEnMots(dernier.le)}`;
  const debut = heureEnMots(premier.le);
  const fin = heureEnMots(dernier.le);
  return debut === fin ? `Le ${dateLongue(premier.le)} à ${debut}` : `Le ${dateLongue(premier.le)}, de ${debut} à ${fin}`;
}

/** Où poser l'objet dans sa vitrine : la plus grande case entière qui tienne, centré. `null` : aucun dessin. */
export function placeDansLaVitrine(vignette: Vignette | null, boite: Boite, maxScale: number): DessinPose | null {
  if (!vignette || vignette.largeur < 1 || vignette.hauteur < 1) return null;
  const echelle = Math.max(1, Math.min(maxScale, Math.floor((boite.width - 2 * MARGE_VITRINE) / vignette.largeur), Math.floor((boite.height - 2 * MARGE_VITRINE) / vignette.hauteur)));
  return {
    decor: vignette,
    echelle,
    x: Math.round(boite.x + (boite.width - vignette.largeur * echelle) / 2),
    y: Math.round(boite.y + (boite.height - vignette.hauteur * echelle) / 2),
  };
}

/** Les carrés du rang, dans le coin haut gauche de la vitrine : leur écart au bord, et celui qui les sépare. */
const RANG = { marge: 12, ecart: 5, nombre: 5 } as const;

/**
 * Le rang de la rareté, de 1 à 5, en carrés : pleins, de la couleur de la rareté, jusqu'au rang ; vides ensuite. Ils tiennent
 * dans le jour de la vitrine (`MARGE_VITRINE`), que le dessin ne touche jamais.
 */
export function carresDuRang(boite: Boite, rarete: Rarete, taille: number): CardRect[] {
  const y = boite.y + MARGE_VITRINE - taille;
  return Array.from({ length: Math.max(RANG.nombre, RARETES[rarete].rang) }, (_, i) => {
    const x = boite.x + RANG.marge + i * (taille + RANG.ecart);
    return i < RARETES[rarete].rang
      ? { x, y, width: taille, height: taille, radius: 0, color: COULEURS_RARETE[rarete].bord }
      : { x: x + 1, y: y + 1, width: taille - 2, height: taille - 2, radius: 0, color: C.NAVY, stroke: C.LINE_STRONG };
  });
}

/** L'ombre de l'objet, sous lui, en cases : plus étroite que lui, et toujours dans la vitrine. */
export function ombreDuDessin(dessin: DessinPose, boite: Boite): CardRect {
  const largeur = dessin.decor.largeur * dessin.echelle;
  const bas = dessin.y + dessin.decor.hauteur * dessin.echelle;
  const height = Math.min(dessin.echelle, 8);
  const retrait = Math.min(2 * dessin.echelle, Math.floor(largeur / 4));
  const y = Math.min(bas + Math.round(dessin.echelle / 2), boite.y + boite.height - 8 - height);
  return { x: dessin.x + retrait, y, width: largeur - 2 * retrait, height, radius: 0, color: C.NAVY };
}

/** Le fond de la vitrine, bordé de la couleur de la rareté. */
export const vitrine = (boite: Boite, rarete: Rarete): CardRect => ({ ...boite, radius: 0, color: C.SURFACE, to: C.SURFACE_2, stroke: COULEURS_RARETE[rarete].bord, cut: COUPE });

/** « Légendaire, tête », « Légendaire, familier ». */
const rareteEtPlace = (chose: ChoseRecue) => `${RARETES[chose.rarete].nom}, ${chose.place}`;

/** Ce que dit l'origine, sous le chiffre clé d'un objet seul. */
const DETAIL_ORIGINE = { achat: "au prix de sa rareté", pochette: "un objet tiré au sort", marche_achat: "auprès d'un autre Gaulois", premiers_pas: "un booster offert" } as const;
function detailDeLOrigine(achat: AchatDuVillage): string {
  if (achat.emplacement === FAMILIER) return "un familier tiré au sort";
  if (achat.emplacement === BANNIERE) return "le fond de son image /gaulois";
  if (achat.emplacement === CARTE) return "la finition de sa carte du podium";
  if (achat.emplacement === MODELE) return achat.nature === "pochette" ? "un Gaulois unique tiré au sort" : "un corps de créature pour son Gaulois";
  return DETAIL_ORIGINE[achat.nature];
}

/** Le nom de ce qui a été reçu, au-dessus de son nom : « Objet », « Familier », « Bannière » ou « Gaulois unique ». */
const SORTES: Readonly<Record<string, string>> = { [FAMILIER]: "Familier", [BANNIERE]: "Bannière", [MODELE]: "Gaulois unique", [CARTE]: "Finition de carte" };
const sorteDeLAchat = (achat: AchatDuVillage): string => SORTES[achat.emplacement] ?? "Objet";

/**
 * Le titre de l'image : « @ » et le nom Discord, sans ce que la police des noms ne sait pas dessiner (émoji, idéogrammes),
 * comme l'image de bienvenue. S'il n'en reste ni lettre ni chiffre, ou sans nom Discord, le nom de secours. `draws` : la police
 * sait-elle dessiner ce caractère ? Sans elle (les tests), tout se dessine.
 */
export function nomSurLImage(annonce: Pick<AnnonceDesAchats, "nom" | "discord">, draws: (char: string) => boolean = () => true): string {
  if (!annonce.discord) return annonce.nom;
  const garde = [...annonce.discord]
    .filter((char) => char === " " || draws(char))
    .join("")
    .replace(/ +/g, " ")
    .trim();
  return /[\p{L}\p{N}]/u.test(garde) ? `@${garde}` : annonce.nom;
}

/** Le texte écrit sur les fonds de couleur. */
const ECRITURE = "#FFFFFF";
/** Le contraste à garder entre ce texte et le fond : celui d'un petit texte (WCAG AA), avec une marge pour le quadrillage. */
const CONTRASTE = 5.2;
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Une couleur, foncée : `part` de 0 (noir) à 1 (elle-même). */
const foncer = (hex: string, part: number): string => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * part).toString(16).padStart(2, "0")).join("")}`;
/** La couleur du fond derrière une carte, là où rien n'est écrit : celle de sa rareté, à peine foncée. */
export const fondVif = (rarete: Rarete): string => foncer(COULEURS_RARETE[rarete].bord, 0.88);
/** La même, foncée juste assez pour qu'un texte blanc s'y lise : à côté des cartes. */
export function fondDeRarete(rarete: Rarete): string {
  for (let part = 0.88; part > 0; part -= 0.02) {
    const c = foncer(COULEURS_RARETE[rarete].bord, part);
    if (1.05 / (luminance(c) + 0.05) >= CONTRASTE) return c;
  }
  return C.NAVY;
}

/** La clé du fond d'un achat, celle de sa carte sur le site. */
const cleDeLAchat = ({ emplacement, objet }: AchatDuVillage): string =>
  emplacement === FAMILIER ? cleDuFamilier(objet) : emplacement === MODELE ? cleDuModele(objet) : emplacement === BANNIERE ? `banniere/${objet}` : emplacement === CARTE ? `finition/${objet}` : cleDeLObjet(emplacement, objet);

/** La marge d'un texte dans sa carte, l'écart le plus petit entre deux cartes, et entre une carte et ses mots. */
const DANS_LA_CARTE = 16;
const ECART = 13;
const A_COTE = 24;

/** La largeur de chaque carte, en cases : une bannière prend la sienne tant que la rangée tient dans l'image. */
function largeursDesCartes(achats: readonly AchatDuVillage[]): number[] {
  const { largeur, large, echelle } = CARTE_ROBOT;
  const voulues = achats.map((a) => (a.emplacement === BANNIERE ? large : largeur));
  const total = voulues.reduce((somme, l) => somme + l * echelle, 0) + (achats.length + 1) * ECART;
  return total <= WIDTH ? voulues : achats.map(() => largeur);
}

const enCapitale = (mot: string) => mot.charAt(0).toLocaleUpperCase("fr") + mot.slice(1);
/** L'heure d'un achat sur sa carte ; avec son jour si l'image en couvre plusieurs : « 14/11, 22 h 05 ». */
const quandEnCourt = (le: string, unJour: boolean): string => (unJour ? heureEnMots(le) : `${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit" }).format(new Date(le))}, ${heureEnMots(le)}`);

/** Ce qui est écrit sur une carte : le nom et son emplacement en tête, la rareté et l'heure en pied. */
function ecritsDeLaCarte(achat: AchatDuVillage, chose: ChoseRecue, boite: Boite, { quand, origine }: { quand: string | null; origine: boolean }, measure: Measure): CardText[] {
  const encre = tonsDe(rareteDeLaCarte(chose.rarete)).encre;
  const x = boite.x + DANS_LA_CARTE;
  const width = boite.width - 2 * DANS_LA_CARTE;
  // Un nom trop long pour une ligne lisible passe sur deux, assez petites pour tenir dans le bandeau.
  const lignes = fittedLines(chose.nom, "carte", 36, 24, width, measure, 24);
  const texts: CardText[] = lignes.map((l, i) => ({ ...l, x, y: boite.y + (lignes.length > 1 ? 26 + i * 20 : 35), font: "carte", color: encre }));
  const place = enCapitale(chose.place);
  const court = origineDe(achat).court;
  const complet = `${place}, ${court.charAt(0).toLocaleLowerCase("fr")}${court.slice(1)}`;
  // « Gaulois unique, pochette des Gaulois uniques » ne tient pas : la pochette dit déjà ce que c'est.
  const sous = !origine ? place : measure(complet, "strong", 12) <= width ? complet : court;
  texts.push({ ...fitted(sous, "strong", lignes.length > 1 ? 15 : 18, 12, width, measure), x, y: boite.y + (lignes.length > 1 ? 62 : 57), font: "strong", color: encre });
  const pied = boite.y + boite.height - 17;
  // « Légendaire de saison » ne laisse pas de place à l'heure : « Saison », comme sur les cartes du site.
  const nom = quand && chose.rarete === "saison" ? "Saison" : RARETES[chose.rarete].nom;
  const apresLIcone = x + 30;
  const large = measure(nom, "strong", 20);
  texts.push({ text: nom, x: apresLIcone, y: pied, size: 20, font: "strong", color: encre });
  if (quand) texts.push({ ...fitted(quand, "strong", 18, 12, boite.x + boite.width - DANS_LA_CARTE - apresLIcone - large - 10, measure), x: boite.x + boite.width - DANS_LA_CARTE, y: pied, font: "strong", color: encre, anchor: "end" });
  return texts;
}

/**
 * Quoi écrire et où, à partir de l'annonce et du dessin de chaque objet (`vignettes`, dans l'ordre des achats) : se teste
 * sans police. Un objet que ce code ne connaît pas n'arrive jamais ici (`lireReponseDesAchats` l'écarte). `draws` : voir
 * `nomSurLImage`.
 */
export function achatsCard(annonce: AnnonceDesAchats, vignettes: readonly (Vignette | null)[], siteUrl: string, measure: Measure, draws?: (char: string) => boolean): AchatsCard {
  const { achats } = annonce;
  const n = achats.length;
  const seul = achats[0]?.emplacement;
  const UN_SEUL: Readonly<Record<string, string>> = { [FAMILIER]: "Nouveau familier pour son Gaulois", [BANNIERE]: "Nouvelle bannière pour son Gaulois", [MODELE]: "Nouveau Gaulois unique", [CARTE]: "Nouvelle finition pour sa carte" };
  // Plusieurs finitions de carte seules, ou une liste trop longue : « 2 nouvelles finitions de carte », sans « pour son Gaulois ».
  const kicker = n === 1 ? (UN_SEUL[seul ?? ""] ?? "Nouvel objet pour son Gaulois") : achats.every((a) => a.emplacement === CARTE) || measure(`${nouveautes(achats)} pour son Gaulois`, "strong", 19) > WIDTH - 2 * MARGIN - LOGO.size - 40 ? nouveautes(achats) : `${nouveautes(achats)} pour son Gaulois`;
  // Un nom Discord peut compter 32 lettres larges : le titre descend jusqu'à 22 pixels plutôt que d'être coupé.
  const head = pageHead({ path: "/village", title: nomSurLImage(annonce, draws), name: true, titleMin: 22, kicker, period: periodeDesAchats(achats) }, measure);
  const rects: CardRect[] = [...head.rects];
  const texts: CardText[] = [...head.texts];
  const ecrits: CardText[] = [];
  const dessins: DessinPose[] = [];
  const cartes: CarteDuRobot[] = [];
  const { echelle } = CARTE_ROBOT;
  const height = CARTE_ROBOT.hauteur * echelle;
  const largeurs = largeursDesCartes(achats);
  const total = largeurs.reduce((somme, l) => somme + l * echelle, 0);
  // Deux cartes debout ont leurs mots à côté d'elles ; sinon tout est écrit sur les cartes.
  const aCote = n === 2 && largeurs.every((l) => l === CARTE_ROBOT.largeur);
  const unJour = memeJour(achats);
  const jour = (WIDTH - total) / (n + 1);
  let x = jour;
  achats.forEach((achat, i) => {
    const objet = choseDe(achat)!;
    const largeur = largeurs[i]!;
    const width = largeur * echelle;
    const gauche = n === 1 ? WIDTH - MARGIN - width : aCote ? MARGIN + i * (WIDTH / 2 - MARGIN / 2) : Math.round(x);
    x += width + jour;
    const boite: Boite = { x: gauche, y: TOP, width, height };
    const vignette = vignettes[i] ?? null;
    const scene = achat.emplacement === BANNIERE;
    const place = vignette && !scene ? placerSurLaCarte(vignette, largeur, achat.emplacement === FAMILIER || achat.emplacement === MODELE ? "sol" : "centre") : null;
    cartes.push({ x: boite.x, y: boite.y, largeur, rarete: objet.rarete, cle: cleDeLAchat(achat), dessin: vignette, scene, place });
    if (vignette && place) dessins.push({ decor: vignette, x: boite.x + place.x * echelle, y: boite.y + place.y * echelle, echelle: place.k * echelle });
    ecrits.push(...ecritsDeLaCarte(achat, objet, boite, { quand: n === 1 || aCote ? null : quandEnCourt(achat.le, unJour), origine: n > 1 && !aCote }, measure));
    if (aCote) {
      const mots = boite.x + width + A_COTE;
      const place = (i === 0 ? MARGIN + WIDTH / 2 - MARGIN / 2 : WIDTH) - A_COTE - mots;
      const lignes: [string, CardText["font"], number][] = [
        [rareteEtPlace(objet), "strong", 24],
        [origineDe(achat).court, "body", 22],
        [unJour ? heureEnMots(achat.le) : `${dateLongue(achat.le).replace(/ \d{4}$/, "")} à ${heureEnMots(achat.le)}`, "body", 22],
      ];
      lignes.forEach(([text, font, size], j) => texts.push({ ...fitted(text, font, size, 15, place, measure), x: mots, y: TOP + height / 2 - 24 + j * 36, font, color: ECRITURE }));
    }
  });

  if (n === 1) {
    const achat = achats[0]!;
    const objet = choseDe(achat)!;
    const width = cartes[0]!.x - SEULE.gap - MARGIN;
    // Les deux chiffres clés occupent la hauteur de la carte : ce qui reste sous eux passe entre les deux, et au-dessus.
    const blocs = (y: number, ecart: number) => {
      const nom = kpiParts([{ label: sorteDeLAchat(achat), value: objet.nom, hint: { text: rareteEtPlace(objet), strong: true } }], { x: MARGIN, y, width, valueSize: 64, minValueSize: 26, wrapSize: NOM_SUR_DEUX_LIGNES }, measure);
      const origine = kpiParts([{ label: "Origine", value: origineDe(achat).court, hint: { text: detailDeLOrigine(achat) } }], { x: MARGIN, y: nom.bottom + ecart, width, valueSize: 56, minValueSize: 26 }, measure);
      return { nom, origine };
    };
    const reste = Math.max(0, TOP + height - blocs(TOP, 26).origine.bottom);
    const { nom, origine } = blocs(TOP + Math.round(reste / 4), 26 + Math.round(reste / 2));
    rects.push(...nom.rects, ...origine.rects);
    texts.push(...nom.texts, ...origine.texts);
  }

  texts.push(...pageFoot(shownAddress(siteUrl, "/village"), reserveDe(achats), HEIGHT - 24, measure).texts);
  // Vive derrière les cartes, plus foncée là où l'on écrit : à gauche d'un objet seul, à côté de deux cartes.
  const couleurs: ArretDeCouleur[] =
    n === 1
      ? [{ x: cartes[0]!.x / WIDTH, couleur: fondDeRarete(cartes[0]!.rarete) }, { x: (cartes[0]!.x + (cartes[0]!.largeur * echelle) / 2) / WIDTH, couleur: fondVif(cartes[0]!.rarete) }]
      : cartes.map((c) => ({ x: (c.x + (c.largeur * echelle) / 2 + (aCote ? 120 : 0)) / WIDTH, couleur: aCote ? fondDeRarete(c.rarete) : fondVif(c.rarete) }));
  // Sur une couleur, tout s'écrit en blanc, sans la lueur bleue.
  return { width: WIDTH, height: HEIGHT, rects, texts: texts.map((t) => ({ ...t, glow: false, color: ECRITURE })), logo: LOGO, dessins, cartes, ecrits, couleurs };
}

/**
 * Le nom d'un objet sous sa vitrine : une ligne s'il y tient, même en petit ; sinon deux, coupées entre deux mots au plus
 * près du milieu (« Tricorne du capitaine de la Perle noire », 29 novembre 2026), jamais plus petites que la ligne seule.
 */
export function lignesDuNom(nom: string, largeur: number, measure: Measure): { text: string; size: number }[] {
  return fittedLines(nom, "strong", 28, 17, largeur, measure, 26);
}

/** L'écart entre les deux lignes d'un nom sous sa vitrine, et ce dont la rangée descend alors. */
export const INTERLIGNE_DU_NOM = 28;

/** Ce que l'image dit, pour un lecteur d'écran : Discord le lit comme description du fichier. */
export const achatsImageAlt = (annonce: AnnonceDesAchats): string => annonceEnMots(annonce).join(" ").slice(0, 1024);

/** Les lueurs des cartes, chacune de la couleur de sa rareté, sous elles toutes. */
const lueurs = (cartes: readonly CarteDuRobot[], width: number, height: number): Buffer =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><filter id="lueur" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><feGaussianBlur stdDeviation="14"/></filter></defs><g filter="url(#lueur)" opacity="0.7">` +
      cartes.map((c) => `<rect x="${c.x}" y="${c.y}" width="${c.largeur * CARTE_ROBOT.echelle}" height="${CARTE_ROBOT.hauteur * CARTE_ROBOT.echelle}" rx="14" fill="${COULEURS_RARETE[c.rarete].texte}"/>`).join("") +
      `</g></svg>`,
  );

/** Dessine l'image en PNG : les cartes s'il y en a, chaque objet à sa place, puis ce qui est écrit sur les cartes. */
export async function renderAchatsCard(card: AchatsCard, fonts: GazetteFonts, root: string): Promise<Buffer> {
  const layers: OverlayOptions[] = [];
  const { cartes = [], ecrits = [], width, height } = card;
  if (cartes.length > 0) layers.push({ input: lueurs(cartes, width, height), left: 0, top: 0 });
  for (const c of cartes) {
    layers.push({ input: await peindreLaCarte(c), left: c.x, top: c.y });
    const icone = iconeDeRarete(c.rarete);
    const png = await sharp(Buffer.from(icone.data), { raw: { width: icone.width, height: icone.height, channels: 4 } }).resize(icone.width * 2, icone.height * 2, { kernel: "nearest" }).png().toBuffer();
    layers.push({ input: png, left: c.x + DANS_LA_CARTE, top: c.y + CARTE_ROBOT.hauteur * CARTE_ROBOT.echelle - 35 });
  }
  for (const dessin of card.dessins) {
    const { data, width, height } = pixelsDuDessin(dessin);
    const png = await sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
    layers.push({ input: png, left: dessin.x, top: dessin.y });
  }
  if (ecrits.length > 0) layers.push({ input: Buffer.from(cardSvg({ width, height, rects: [], texts: ecrits, logo: card.logo }, fonts, { table: false })), left: 0, top: 0 });
  return renderGazetteCard(card, fonts, root, layers);
}
