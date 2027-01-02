/**
 * Range les objets des images du robot Discord, pour qu'il les pose lui-même :
 *   npx tsx scripts/fabriquer-objets-discord.ts [sprites-de-la-maquette.json]
 * Les neuf boosters viennent du dessin du jeu (`src/lib/jeu/boosters-dessins.ts`), fermés et sans leur bande du haut. Le
 * bouclier et la coupe d'un grade viennent de la maquette validée le 1er janvier 2027 : sans son fichier, ceux déjà rangés restent.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { paquetDuBooster, SORTE_DE_LOTERIE, SORTES_DE_BOOSTER } from "../src/lib/jeu/boosters-dessins";
import { rangerTrace } from "../supabase/functions/code-discord/bilan-gif";

const SORTIE = "supabase/functions/code-discord/atelier/objets-traces.ts";

/** Une ligne du fichier : la taille, la palette, puis un numéro par case, 0 pour le vide. */
function ligne(nom: string, w: number, h: number, rvba: ArrayLike<number>): string {
  const couleurs: string[] = [];
  const points = new Uint8Array(w * h);
  for (let i = 0; i < points.length; i++) {
    if (rvba[i * 4 + 3]! < 128) continue;
    const c = [0, 1, 2].map((k) => rvba[i * 4 + k]!.toString(16).padStart(2, "0")).join("");
    let n = couleurs.indexOf(c);
    if (n < 0) n = couleurs.push(c) - 1;
    points[i] = n + 1;
  }
  if (couleurs.length > 254) throw new Error(`${nom} : trop de couleurs`);
  return `  ${JSON.stringify(nom)}: [${w}, ${h}, "${couleurs.join("")}", "${rangerTrace(points)}"],`;
}

const lignes = [...SORTES_DE_BOOSTER, SORTE_DE_LOTERIE].map((sorte) => {
  const p = paquetDuBooster(sorte);
  return ligne(sorte, p.width, p.height, p.data);
});
const maquette = process.argv[2];
if (maquette !== undefined) {
  const sprites = JSON.parse(readFileSync(maquette, "utf8")) as Record<string, [number, number, string]>;
  for (const nom of ["blason", "coupe"]) {
    const [w, h, octets] = sprites[`b-${nom}`]!;
    const { data } = await sharp(Buffer.from(octets, "base64")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    lignes.push(ligne(nom, w, h, data));
  }
} else if (existsSync(SORTIE)) lignes.push(...readFileSync(SORTIE, "utf8").split("\n").filter((l) => /^ {2}"(blason|coupe)":/.test(l)));

writeFileSync(
  SORTIE,
  `/**
 * Fabriqué par \`scripts/fabriquer-objets-discord.ts\` : ne pas modifier à la main. Les boosters du jeu, le bouclier et la
 * coupe d'un grade : largeur, hauteur, palette, puis les cases rangées par \`rangerTrace\` (\`bilan-gif.ts\`).
 */
export const OBJETS = {
${lignes.join("\n")}
} as const satisfies Record<string, readonly [number, number, string, string]>;
`,
);
console.log(SORTIE, lignes.length, "objets");
