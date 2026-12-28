/**
 * Les icônes du jeu sur les images du robot : constructions, navires et bombes, en SVG (demande du pilote, 28 décembre 2026 :
 * « je veux voir les véritables icon de defence de silo de bateau »). Les planches sont celles de `public/openfront/`
 * (`resources/atlases/` d'OpenFront, CC BY-SA 4.0, copiées telles quelles) ; formes, couleurs et tailles viennent de
 * `rejeu/details.ts`, repris du client du jeu (AGPL-3.0) : voir son en-tête. Modifié le 28/12/2026 : dessin en SVG, sans toile.
 * © OpenFront and Contributors : voir NOTICE.md.
 */
import { join } from "node:path";
import sharp from "sharp";
import { couleurBord, type Rgb } from "./carte-dessin";
import { BOMBE, BORD, CASE_ICONE, CASE_UNITE, COLONNE_DE_L_UNITE, couleurDeSprite, couleursDeConstruction, FORMES, RAYON, sommetsDeForme } from "./rejeu/details";
import { CONSTRUCTIONS } from "./rejeu/film";

const css = (c: Rgb) => `rgb(${c.map(Math.round).join(",")})`;
const nb = (n: number) => String(Math.round(n * 10) / 10);

export interface IconesDuJeu {
  /** À mettre une fois dans chaque SVG qui pose une icône. */
  defs: string;
  /** La couronne du jeu, son pied au milieu en (x, y). */
  couronne: (x: number, y: number, largeur: number) => string;
  /** L'explosion d'une bombe, `age` de 0 à `AGES_EXPLOSION` - 1, centrée en (x, y). */
  explosion: (x: number, y: number, diametre: number, age: number) => string;
  /** Une construction, un navire ou une bombe (`code` dans `UNITES`), centré en (x, y). `cote` : le côté d'une ville, en pixels. */
  poser: (code: number, x: number, y: number, cote: number, couleur: Rgb, chantier?: boolean) => string;
}

/** Les images de l'explosion gardées, dans fx-atlas.png (première ligne, neuf images de 60 pixels de côté). */
const IMAGES_EXPLOSION = [1, 2, 4, 5, 7] as const;
export const AGES_EXPLOSION = IMAGES_EXPLOSION.length;
const CASE_EXPLOSION = 60;

export async function chargerIconesDuJeu(root: string): Promise<IconesDuJeu> {
  const planche = join(root, "public/openfront/icon-atlas.png");
  const glyphes = await Promise.all(
    Array.from({ length: CONSTRUCTIONS }, (_, k) => sharp(planche).extract({ left: k * CASE_ICONE, top: 0, width: CASE_ICONE, height: CASE_ICONE }).png().toBuffer()),
  );
  const { data, info } = await sharp(join(root, "public/openfront/unit-atlas.png")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const fx = await Promise.all(
    IMAGES_EXPLOSION.map((k) => sharp(join(root, "public/openfront/fx-atlas.png")).extract({ left: k * CASE_EXPLOSION, top: 0, width: CASE_EXPLOSION, height: CASE_EXPLOSION }).resize(CASE_EXPLOSION * 4, CASE_EXPLOSION * 4, { kernel: "nearest" }).png().toBuffer()),
  );
  const couronne = await sharp(join(root, "public/openfront/status-atlas.png")).extract({ left: 0, top: 0, width: 256, height: 256 }).trim().resize(120).png().toBuffer({ resolveWithObject: true });
  const defs = `<defs><image id="couronne" width="${couronne.info.width}" height="${couronne.info.height}" href="data:image/png;base64,${couronne.data.toString("base64")}"/>${fx.map((g, k) => `<image id="explosion${k}" width="${CASE_EXPLOSION}" height="${CASE_EXPLOSION}" href="data:image/png;base64,${g.toString("base64")}"/>`).join("")}${glyphes.map((g, k) => `<image id="glyphe${k}" width="${CASE_ICONE}" height="${CASE_ICONE}" href="data:image/png;base64,${g.toString("base64")}"/>`).join("")}</defs>`;

  const sprites = new Map<string, string>();
  const sprite = (code: number, couleur: Rgb): string => {
    const bombe = code >= 8;
    const cle = bombe ? String(code) : `${code}:${couleur.join()}`;
    let dessin = sprites.get(cle);
    if (dessin === undefined) {
      const teintes = new Map<string, string>();
      for (let y = 0; y < CASE_UNITE; y++) {
        for (let x = 0; x < CASE_UNITE; x++) {
          const i = (y * info.width + COLONNE_DE_L_UNITE[code]! * CASE_UNITE + x) * 4;
          if (data[i + 3]! < 3) continue;
          const teinte = css(couleurDeSprite(data[i]!, bombe ? BOMBE.territoire : couleur, bombe ? BOMBE.bord : couleurBord(couleur)));
          teintes.set(teinte, `${teintes.get(teinte) ?? ""}M${x} ${y}h1v1h-1z`);
        }
      }
      dessin = [...teintes].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join("");
      sprites.set(cle, dessin);
    }
    return dessin;
  };

  const poser: IconesDuJeu["poser"] = (code, x, y, cote, couleur, chantier = false) => {
    if (code >= CONSTRUCTIONS) {
      // Un pixel du jeu fait un nombre entier de pixels : le dessin reste net.
      const pixel = Math.max(1, Math.round(cote / 10));
      const t = (CASE_UNITE * pixel) / 2;
      return `<g transform="translate(${Math.round(x - t)},${Math.round(y - t)}) scale(${pixel})" shape-rendering="crispEdges">${sprite(code, couleur)}</g>`;
    }
    const f = FORMES[code]!;
    const { fond, bord } = couleursDeConstruction(couleur, chantier);
    const carre = cote * f.echelle;
    const forme = (r: number, teinte: Rgb) => {
      const sommets = sommetsDeForme(code, x, y, r);
      return sommets.length > 0 ? `<polygon fill="${css(teinte)}" points="${sommets.map(([a, b]) => `${nb(a)},${nb(b)}`).join(" ")}"/>` : `<circle fill="${css(teinte)}" cx="${nb(x)}" cy="${nb(y)}" r="${nb(r)}"/>`;
    };
    // Dans le jeu, l'icône garde sa taille quelle que soit l'échelle de la forme.
    const t = cote * f.icone;
    return `${forme(carre * RAYON, bord)}${forme(carre * RAYON - cote * BORD, fond)}<use href="#glyphe${code}" transform="translate(${nb(x - t / 2)},${nb(y - t / 2)}) scale(${(t / CASE_ICONE).toFixed(3)})"/>`;
  };
  return {
    defs,
    poser,
    couronne: (x, y, largeur) => {
      const e = largeur / couronne.info.width;
      const h = couronne.info.height * e;
      // Un liseré de nuit : la couronne se lit sur la neige comme sur la mer.
      const ombre = [[-2, 0], [2, 0], [0, -2], [0, 2]].map(([dx, dy]) => `<use href="#couronne" filter="url(#nuit-couronne)" transform="translate(${nb(x - largeur / 2 + dx!)},${nb(y - h + dy!)}) scale(${e.toFixed(3)})"/>`).join("");
      return `<filter id="nuit-couronne"><feFlood flood-color="#0A1230"/><feComposite in2="SourceAlpha" operator="in"/></filter>${ombre}<use href="#couronne" transform="translate(${nb(x - largeur / 2)},${nb(y - h)}) scale(${e.toFixed(3)})"/>`;
    },
    explosion: (x, y, diametre, age) => `<use href="#explosion${age}" transform="translate(${nb(x - diametre / 2)},${nb(y - diametre / 2)}) scale(${(diametre / CASE_EXPLOSION).toFixed(3)})"/>`,
  };
}
