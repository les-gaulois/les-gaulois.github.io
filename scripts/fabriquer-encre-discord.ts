/**
 * Trace une fois pour toutes les lettres fines des images du robot Discord (pseudos, plaques) :
 *   npx tsx scripts/fabriquer-encre-discord.ts
 * La fonction Supabase n'a ni police ni outil de dessin : elle pose ces lettres point par point (`atelier/encre.ts`).
 * Police : Inter, graisse 700 (SIL Open Font License, comme sur le site). À relancer seulement pour une taille ou un signe de plus.
 */
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { GazetteFonts } from "../src/lib/gazette-image";
import { rangerTrace } from "../supabase/functions/code-discord/bilan-gif";

const TAILLES = [28, 32, 38, 42] as const;
const entre = (a: number, b: number): string[] => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i));
const SIGNES = [...entre(0x21, 0x7e), ...entre(0xa1, 0xff).filter((c) => c !== String.fromCharCode(0xad)), "Œ", "œ", "Ÿ", "’", "–", "…", "€", "Š", "š", "Ž", "ž", "Ł", "ł"];

const fonts = new GazetteFonts(process.cwd());
const lignes: string[] = [];
for (const size of TAILLES) {
  const traces: string[] = [];
  for (const text of SIGNES) {
    const avance = fonts.width(text, "strong", size);
    const [w, h, ox, oy] = [Math.ceil(avance) + 30, Math.ceil(size * 1.6), 15, Math.ceil(size * 1.15)];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${fonts.paths({ text, x: ox, y: oy, size, font: "strong", color: "#FFFFFF" })}</svg>`;
    const { data } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const a = (x: number, y: number): number => Math.round(data[(y * w + x) * 4 + 3]! / 17);
    let [x0, y0, x1, y1] = [w, h, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a(x, y) > 0) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
    if (x1 <= x0) continue;
    const points = new Uint8Array((x1 - x0) * (y1 - y0));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) points[(y - y0) * (x1 - x0) + x - x0] = a(x, y);
    traces.push(`    ${JSON.stringify(text)}: [${avance.toFixed(2)}, ${x1 - x0}, ${y1 - y0}, ${x0 - ox}, ${y0 - oy}, "${rangerTrace(points)}"],`);
  }
  lignes.push(`  ${size}: {`, ...traces, "  },");
}
const sortie = "supabase/functions/code-discord/atelier/encre-tracee.ts";
writeFileSync(
  sortie,
  `/**
 * Fabriqué par \`scripts/fabriquer-encre-discord.ts\` : ne pas modifier à la main. Le tracé d'Inter 700 (SIL Open Font License
 * 1.1, © The Inter Project Authors), lettre par lettre. Pour chaque signe : son avance, la largeur et la hauteur du tracé, sa
 * place depuis le point d'écriture, puis l'opacité de chaque point, de 0 à 15, rangée par \`rangerTrace\` (\`bilan-gif.ts\`).
 */
export type TraceDeLettre = readonly [number, number, number, number, number, string];
export const ENCRE: Readonly<Record<${TAILLES.join(" | ")}, Readonly<Record<string, TraceDeLettre>>>> = {
${lignes.join("\n")}
};
`,
);
console.log(sortie, SIGNES.length, "signes");
