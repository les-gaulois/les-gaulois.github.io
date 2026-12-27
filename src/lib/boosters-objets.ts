/**
 * La carte de chaque objet qu'un booster peut donner sur Discord (docs/direction/28-2-les-boosters-sur-discord.md, maquette
 * validée le 26 décembre 2026) : le dessin en grand, son nom, sa rareté, sur la couleur de cette rareté. Le site les
 * dessine à chaque construction (`commandes-discord.ts`) ; la fonction `code-discord` ne donne à Discord que leur adresse.
 * Tout objet ajouté au jeu y entre de lui-même. Construction du site seulement.
 */
import { BANNIERES } from "../../supabase/functions/code-discord/bannieres/index";
import { FAMILIERS } from "../../supabase/functions/code-discord/familiers/index";
import { MODELES_DU_BOOSTER } from "../../supabase/functions/code-discord/modeles/index";
import { BANNIERE, CARTE, FAMILIER, MODELE, vignetteDeLAchat } from "./achats-discord";
import { placerDansLaBoite } from "./duels-image";
import { INSTANT_DU_CADRE_FIGE, peindreLeCadre } from "./fx/cadres-carte";
import { EMPLACEMENTS_OBJETS, OBJETS, type RareteDObjet, type Vignette } from "./gaulois";
import { fittedLines, type GazetteCard, type Measure } from "./gazette-image";
import { CADRES } from "./village/cadres";
import { CARTES } from "./village/cartes";

export interface ObjetDeBooster {
  /** Un emplacement de la garde-robe, ou « familier », « banniere », « modele », « carte » (un effet), « cadre ». */
  genre: string;
  id: string;
  nom: string;
  rarete: RareteDObjet;
}

const CADRE = "cadre";

/** Tous les objets payants ou de saison : ceux des boosters, du pass et du booster surprise. */
export function objetsDesBoosters(): ObjetDeBooster[] {
  return [
    ...EMPLACEMENTS_OBJETS.flatMap((genre) => Object.entries(OBJETS[genre]).flatMap(([id, o]): ObjetDeBooster[] => (o.gratuit || !o.rarete ? [] : [{ genre, id, nom: o.nom, rarete: o.rarete }]))),
    ...FAMILIERS.map((f) => ({ genre: FAMILIER, id: f.id, nom: f.nom, rarete: f.rarete })),
    ...BANNIERES.map((b) => ({ genre: BANNIERE, id: b.id, nom: b.nom, rarete: b.rarete })),
    ...MODELES_DU_BOOSTER.map((m) => ({ genre: MODELE, id: m.id, nom: m.nom, rarete: m.rarete })),
    ...CARTES.map((c) => ({ genre: CARTE, id: c.id, nom: c.nom, rarete: c.rarete })),
    ...CADRES.map((c) => ({ genre: CADRE, id: c.id, nom: c.nom, rarete: c.rarete })),
  ];
}

/** Un cadre seul, à l'instant choisi pour son image fixe, sur le fond marine d'une carte. */
function vignetteDuCadre(id: (typeof CADRES)[number]["id"]): Vignette {
  const forme = { largeur: 96, hauteur: 134, rayon: 4.8 };
  const pixels = new Uint8ClampedArray(forme.largeur * forme.hauteur * 4);
  peindreLeCadre(id, INSTANT_DU_CADRE_FIGE, pixels, 0, 0, forme);
  const fond = [10, 18, 48];
  const cases = Array.from({ length: forme.largeur * forme.hauteur }, (_, i) => {
    const a = (pixels[i * 4 + 3] ?? 0) / 255;
    return `#${fond.map((f, k) => Math.round(f * (1 - a) + (pixels[i * 4 + k] ?? 0) * a).toString(16).padStart(2, "0")).join("")}`;
  });
  return { largeur: forme.largeur, hauteur: forme.hauteur, cases };
}

export const dessinDeLObjet = (o: ObjetDeBooster): Vignette | null => (o.genre === CADRE ? vignetteDuCadre(o.id as (typeof CADRES)[number]["id"]) : vignetteDeLAchat({ emplacement: o.genre as never, objet: o.id }));

/** Le fond de chaque rareté, assez sombre pour son écriture claire, et la rareté en mots. */
export const FONDS_DES_RARETES: Readonly<Record<RareteDObjet, { haut: string; bas: string; halo: string; mot: string }>> = {
  commun: { haut: "#2B5F9E", bas: "#12305A", halo: "#4F8ED6", mot: "Commun" },
  "peu-commun": { haut: "#3140B0", bas: "#171F63", halo: "#5668E0", mot: "Peu commun" },
  epique: { haut: "#6A2BB8", bas: "#33105F", halo: "#9756E6", mot: "Épique" },
  mystique: { haut: "#B01E38", bas: "#520817", halo: "#DD4A62", mot: "Mystique" },
  legendaire: { haut: "#95620A", bas: "#4A2D00", halo: "#D79A26", mot: "Légendaire" },
  saison: { haut: "#95620A", bas: "#4A2D00", halo: "#D79A26", mot: "Objet de saison" },
  divin: { haut: "#0B746C", bas: "#033A37", halo: "#1FB3A7", mot: "Divin" },
};

const CLAIR = "#FFF6E0";
const OR = "#FFC61A";
export const CARTE_D_OBJET = { width: 900, height: 360 } as const;
const BOITE = { x: 0, y: 8, width: 420, height: 344 } as const;
const TEXTE = { x: 440, large: 420 } as const;

export function objetCard(o: ObjetDeBooster, measure: Measure): GazetteCard {
  const { width, height } = CARTE_D_OBJET;
  const fond = FONDS_DES_RARETES[o.rarete];
  const dessin = placerDansLaBoite(dessinDeLObjet(o), BOITE, 22, 12);
  // Sans dessin, l'image ne dirait rien de plus que le texte du message : elle est sautée (`commandImages`).
  if (!dessin) throw new Error("objet sans dessin");
  const lignes = fittedLines(o.nom, "strong", 60, 30, TEXTE.large, measure, 52);
  const pas = 62;
  const debut = height / 2 + 6 - ((lignes.length - 1) * pas) / 2;
  const cx = BOITE.x + BOITE.width / 2;
  return {
    width,
    height,
    rects: [
      { x: 0, y: 0, width, height, radius: 0, color: fond.haut, to: fond.bas },
      { x: cx - 164, y: height / 2 - 164, width: 328, height: 328, radius: 164, color: fond.halo, to: fond.haut },
      { x: 0, y: 0, width, height: 8, radius: 0, color: OR },
      { x: 0, y: height - 8, width, height: 8, radius: 0, color: OR },
    ],
    texts: [
      ...lignes.map((l, i) => ({ ...l, x: TEXTE.x, y: debut + i * pas, font: "strong" as const, color: CLAIR })),
      { text: fond.mot, x: TEXTE.x, y: debut + (lignes.length - 1) * pas + 54, size: 38, font: "body", color: CLAIR },
    ],
    dessins: [dessin],
    logo: { x: width - 72, y: 24, size: 48 },
  };
}
