/**
 * Le panneau des boosters en GIF (docs/direction/28-2-les-boosters-sur-discord.md, demande du pilote du 26 décembre 2026) :
 * les neuf boosters tournent en manège, celui de devant s'avance, se déchire, et un vrai objet du jeu en sort dans des rayons
 * à la couleur de sa rareté. Trois ouvertures, puis la boucle recommence là où elle a commencé.
 *
 * Fait vue par vue, en cases, sans navigateur. Rien ne clignote : la lumière s'ouvre et se referme en cercle.
 * Construction du site seulement.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import { dessinDeLObjet, FONDS_DES_RARETES, objetsDesBoosters } from "./boosters-objets";
import { EVENTAIL } from "./boosters-discord";
import { cardSvg, fitted, GazetteFonts, logoLayer } from "./gazette-image";
import { paquetDuBooster, type SorteDeBooster } from "./jeu/boosters-dessins";
import { lireCouleur, Planche } from "./jeu/planche";

/** La scène en cases, et le côté d'une case à l'écran. */
export const SCENE = { largeur: 450, hauteur: 225, cote: 2 } as const;
const { largeur: L, hauteur: H, cote: COTE } = SCENE;
const CX = L / 2;
/** Le milieu des paquets et des objets, sous le titre. */
const CY = 136;

/** Ce que montre chaque ouverture : un booster, et un objet qu'il peut vraiment donner. */
export const OUVERTURES = [
  { sorte: "surprise", genre: "tete", id: "soucoupe-curieuse", echelle: 4 },
  { sorte: "familiers", genre: "familier", id: "phenix", echelle: 3 },
  { sorte: "modeles", genre: "modele", id: "givre", echelle: 3 },
] as const satisfies readonly { sorte: SorteDeBooster; genre: string; id: string; echelle: number }[];

/** Le nombre de vues de chaque temps, et la durée d'une vue. */
const T = { tourne: 13, avance: 5, tremble: 7, dechire: 9, montre: 15, referme: 5 } as const;
const MS = 70;
const FIN = 420;

type Trio = readonly [number, number, number];
const rvb = (c: string): Trio => lireCouleur(c).slice(0, 3) as unknown as Trio;
const CARMIN = { fond: rvb("#7d1022"), rayon: rvb("#981a2e"), coeur: rvb("#c8293f"), bord: rvb("#4a0510") };
const doux = (t: number): number => t * t * (3 - 2 * t);
const rebond = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

interface Teinte { fond: Trio; rayon: Trio; coeur: Trio; bord: Trio }
/** Les rayons qui tournent, un coeur clair et un bord sombre ; `cercle` limite la peinture à un disque. */
function fondEnRayons(p: Planche, t: Teinte, angle: number, cercle = Infinity): void {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const dx = x - CX;
      const dy = y - CY;
      const d = Math.hypot(dx, dy);
      if (d > cercle) continue;
      // Seize rayons : la boucle se referme après un seizième de tour.
      const rai = Math.floor(((Math.atan2(dy, dx) + angle) / (2 * Math.PI)) * 32 + 64) % 2 === 0;
      const c = d < 62 ? t.coeur : d > 236 ? t.bord : rai ? t.rayon : t.fond;
      const i = (y * L + x) * 4;
      p.data[i] = c[0];
      p.data[i + 1] = c[1];
      p.data[i + 2] = c[2];
      p.data[i + 3] = 255;
    }
}

/** Pose un dessin centré, agrandi, penché ou assombri. `de` et `a` : les rangées gardées. */
function poser(p: Planche, s: Planche, cx: number, cy: number, e: number, o: { penche?: number; nuit?: number; de?: number; a?: number } = {}): void {
  const { penche = 0, nuit = 0, de = 0, a = s.height } = o;
  const r = Math.ceil((Math.hypot(s.width, s.height) * e) / 2);
  const cos = Math.cos(penche);
  const sin = Math.sin(penche);
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const sx = Math.floor((x * cos + y * sin) / e + s.width / 2);
      const sy = Math.floor((-x * sin + y * cos) / e + s.height / 2);
      if (sx < 0 || sx >= s.width || sy < de || sy >= a) continue;
      const c = s.couleur(sx, sy);
      if (c && c[3] > 0.5) p.poser(Math.round(cx + x), Math.round(cy + y), [c[0] * (1 - nuit), c[1] * (1 - nuit), c[2] * (1 - nuit), 1]);
    }
}

function planche(genre: string, id: string): Planche {
  const o = objetsDesBoosters().find((x) => x.genre === genre && x.id === id);
  const v = o && dessinDeLObjet(o);
  if (!v) throw new Error(`objet sans dessin : ${genre}/${id}`);
  const p = new Planche(v.largeur, v.hauteur);
  v.cases.forEach((c, i) => c && p.poser(i % v.largeur, Math.floor(i / v.largeur), lireCouleur(c)));
  return p;
}

/** Les confettis d'une ouverture : toujours les mêmes, pour une image identique à chaque construction. */
const CONFETTIS = Array.from({ length: 46 }, (_, i) => {
  const a = i * 2.39996;
  return { vx: Math.cos(a) * (4 + ((i * 7) % 9)), vy: Math.sin(a) * (3 + ((i * 5) % 7)) - 5, c: lireCouleur(["#ffc61a", "#fff6e0", "#5cc8ff", "#ff6b81", "#8df0a8"][i % 5]!), t: 3 + (i % 3) };
});
function confettis(p: Planche, age: number): void {
  for (const c of CONFETTIS) {
    const x = Math.round(CX + c.vx * (age + 3) * 1.4);
    const y = Math.round(CY + c.vy * (age + 3) + 0.32 * age * age);
    for (let j = 0; j < c.t; j++) for (let i = 0; i < c.t; i++) p.poser(x + i, y + j, c.c);
  }
}

/** Le manège : `tour` compte les boosters passés devant ; `recul` (0 à 1) l'enfonce dans l'ombre ; `sauf` n'y est plus. */
function manege(p: Planche, ordre: readonly SorteDeBooster[], tour: number, recul: number, sauf: SorteDeBooster | null): void {
  const n = ordre.length;
  ordre
    .map((sorte, i) => {
      const a = ((i - tour) / n) * 2 * Math.PI;
      return { sorte, x: CX + Math.sin(a) * 182, z: Math.cos(a) };
    })
    .sort((a, b) => a.z - b.z)
    .forEach(({ sorte, x, z }) => {
      if (sorte === sauf) return;
      const e = 1 + 0.42 * z;
      poser(p, paquetDuBooster(sorte), x, CY - 14 + z * 18 + recul * 26, e, { nuit: Math.min(0.72, (1 - z) * 0.2 + recul * 0.45) });
    });
}

/** L'ordre du manège : les trois boosters qui s'ouvrent sont à un tiers de tour l'un de l'autre. */
export function ordreDuManege(): SorteDeBooster[] {
  const autres = EVENTAIL.filter((s) => !OUVERTURES.some((o) => o.sorte === s));
  return OUVERTURES.flatMap((o, i) => [o.sorte, autres[2 * i]!, autres[2 * i + 1]!]);
}

/** Toutes les vues, en cases, et leur durée. La première montre le manège : c'est aussi l'image fixe. */
export function vuesDuPanneau(): { vues: Planche[]; durees: number[] } {
  const ordre = ordreDuManege();
  const vues: Planche[] = [];
  const durees: number[] = [];
  const total = OUVERTURES.length * Object.values(T).reduce((s, v) => s + v, 0);
  const vue = (peindre: (p: Planche, angle: number) => void, ms = MS) => {
    const p = new Planche(L, H);
    // Deux seizièmes de tour sur toute la boucle : lents, et raccord à la fin.
    peindre(p, (vues.length / total) * 2 * (Math.PI / 8));
    vues.push(p);
    durees.push(ms);
  };
  OUVERTURES.forEach((o, rang) => {
    const paquet = paquetDuBooster(o.sorte);
    const objet = planche(o.genre, o.id);
    const rarete = FONDS_DES_RARETES[objetsDesBoosters().find((x) => x.genre === o.genre && x.id === o.id)!.rarete];
    const teinte: Teinte = { fond: rvb(rarete.haut), rayon: rvb(rarete.halo), coeur: rvb("#ffe9a8"), bord: rvb(rarete.bas) };
    // Un grand objet remonte assez pour garder ses pieds dans l'image.
    const cy = Math.min(CY, H - 5 - Math.ceil((objet.height * o.echelle) / 2));
    const devant = 3 * rang;
    const grand = 1.42;
    const COUPE = 12;
    for (let i = 0; i < T.tourne; i++)
      vue((p, a) => {
        fondEnRayons(p, CARMIN, a);
        manege(p, ordre, devant - 3 + 3 * doux((i + 1) / T.tourne), 0, null);
      });
    for (let i = 0; i < T.avance; i++)
      vue((p, a) => {
        const t = rebond((i + 1) / T.avance);
        fondEnRayons(p, CARMIN, a);
        manege(p, ordre, devant, Math.min(1, t), o.sorte);
        poser(p, paquet, CX, CY + 4 * (1 - t), grand + (1.9 - grand) * t);
      });
    for (let i = 0; i < T.tremble; i++)
      vue((p, a) => {
        fondEnRayons(p, CARMIN, a);
        manege(p, ordre, devant, 1, o.sorte);
        fondEnRayons(p, teinte, a, 70 + i * 6);
        const force = 0.03 + i * 0.011;
        poser(p, paquet, CX + (i % 2 ? 2 : -2), CY, 1.9, { penche: i % 2 ? force : -force });
      });
    for (let i = 0; i < T.dechire; i++)
      vue((p, a) => {
        const t = (i + 1) / T.dechire;
        fondEnRayons(p, CARMIN, a);
        if (t < 0.6) manege(p, ordre, devant, 1, o.sorte);
        fondEnRayons(p, teinte, a, 112 + 200 * doux(Math.min(1, t * 1.3)));
        const chute = 190 * t * t;
        poser(p, objet, CX, cy + 26 * (1 - rebond(t)), Math.max(0.4, o.echelle * rebond(t)));
        confettis(p, i + 1);
        // Le sachet tombe devant l'objet ; sa bande du haut s'envole.
        poser(p, paquet, CX, CY + chute, 1.9, { de: COUPE });
        poser(p, paquet, CX + 150 * t, CY - 90 * Math.sin(t * 2.4), 1.9, { a: COUPE, penche: 1.4 * t });
      });
    for (let i = 0; i < T.montre; i++)
      vue(
        (p, a) => {
          fondEnRayons(p, teinte, a);
          confettis(p, T.dechire + i + 1);
          poser(p, objet, CX, cy + Math.round(1.6 * Math.sin((i / T.montre) * 2 * Math.PI)), o.echelle);
        },
        i === T.montre - 1 ? FIN : MS + 10,
      );
    for (let i = 0; i < T.referme; i++)
      vue((p, a) => {
        const t = (i + 1) / T.referme;
        fondEnRayons(p, CARMIN, a);
        manege(p, ordre, devant, 1 - t, null);
        if (t < 1) {
          fondEnRayons(p, teinte, a, 250 * (1 - doux(t)));
          poser(p, objet, CX, cy, Math.max(0.3, o.echelle * (1 - doux(t))));
        }
      });
  });
  return { vues, durees };
}

/** Le GIF fini : les cases agrandies, le titre, le logo et les filets d'or par-dessus. */
export async function renderPanneauGif(fonts: GazetteFonts, root: string): Promise<Buffer> {
  const width = L * COTE;
  const height = H * COTE;
  const titre = { ...fitted("Ouvre tes boosters", "cases", 80, 40, width - 190, fonts.width), x: width / 2, y: 78, font: "cases" as const, anchor: "middle" as const };
  const ombre = [[-4, 0], [4, 0], [0, -4], [0, 4], [3, 3], [-3, 3], [3, -3], [-3, -3], [0, 8]].map(([x = 0, y = 0]) => ({ ...titre, x: titre.x + x, y: titre.y + y, color: "#2b0309" }));
  const rects = [0, height - 6].map((y) => ({ x: 0, y, width, height: 6, radius: 0, color: "#FFC61A" }));
  const dessus = await sharp(Buffer.from(cardSvg({ width, height, logo: { x: 0, y: 0, size: 0 }, rects, texts: [...ombre, { ...titre, color: "#FFF6E0" }] }, fonts, { table: false }))).png().toBuffer();
  const logo = await logoLayer(root, 54);
  const { vues, durees } = vuesDuPanneau();
  const images: Buffer[] = [];
  for (const v of vues)
    images.push(
      await sharp(await sharp(Buffer.from(v.data.buffer), { raw: { width: L, height: H, channels: 4 } }).resize(width, height, { kernel: "nearest" }).png({ compressionLevel: 1 }).toBuffer())
        .composite([{ input: dessus }, ...(logo ? [{ input: logo, left: width - 72, top: 18 }] : [])])
        .removeAlpha()
        .png({ compressionLevel: 1 })
        .toBuffer(),
    );
  return sharp(images, { join: { animated: true } }).gif({ delay: durees, loop: 0, effort: 7, colours: 128, dither: 0, interFrameMaxError: 4 }).toBuffer();
}

let duSite: Promise<{ gif: Buffer; adresse: string }> | undefined;
/** Le GIF et son adresse sur le site, fabriqués une seule fois par construction. */
export function panneauGifDuSite(): Promise<{ gif: Buffer; adresse: string }> {
  duSite ??= renderPanneauGif(new GazetteFonts(process.cwd()), process.cwd()).then((gif) => {
    // Au-delà, la fonction `code-discord` ne le lirait pas (`MAX_PANEL_BYTES`) : mieux vaut le voir à la construction.
    if (gif.length > 5_000_000) throw new Error(`le GIF des boosters pèse ${gif.length} octets : cinq millions au plus`);
    return { gif, adresse: `/commandes/boosters.gif?v=${createHash("sha256").update(gif).digest("hex").slice(0, 12)}` };
  });
  return duSite;
}
