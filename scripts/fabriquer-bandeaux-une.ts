/**
 * Dessine les bandeaux « À la une » du marché sur Discord (27 décembre 2026, maquette validée par le pilote), un par rareté : le
 * fond de la rareté (`FONDS_DU_MARCHE`), tramé, deux Gaulois au carnyx et le titre dans l'écriture du jeu. Écrit
 * `supabase/functions/code-discord/bandeaux-une.ts`, où le robot les prend : il ne sait pas dessiner ce texte lui-même.
 * À relancer après tout changement du dessin : `npx tsx scripts/fabriquer-bandeaux-une.ts`. N'envoie rien.
 */
import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { FONDS_DU_MARCHE } from "../src/lib/carte-image";
import { ecrireFrappe } from "../src/lib/jeu/ecriture";
import { cerne, melange, Planche, R, rr } from "../src/lib/jeu/planche";
import { casesDuGaulois, GAULOIS_LARGEUR, TENUE_DE_DEPART } from "../supabase/functions/code-discord/gaulois";

export const FICHIER = "supabase/functions/code-discord/bandeaux-une.ts";
export const RARETES_DU_MARCHE = ["commun", "peu-commun", "epique", "mystique", "legendaire"] as const;
type Rarete = (typeof RARETES_DU_MARCHE)[number];

/** La taille en cases, et le côté d'une case en pixels : 1 200 pixels de large, comme l'image de l'annonce. */
const [LARGEUR, HAUTEUR, CASE] = [300, 52, 4];
/** La trame de Bayer, quatre sur quatre : les teintes se fondent sans dégradé. */
const TRAME = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const ETINCELLES = [[70, 11, 2], [72, 42, 1], [230, 10, 1], [228, 41, 2]] as const;

export function dessinerLeBandeau(rarete: Rarete): Planche {
  const f = FONDS_DU_MARCHE[rarete];
  const nuit = melange(f.bas, "#000000", 0.45);
  const g = new Planche(LARGEUR, HAUTEUR);
  rr(g, 0, 0, LARGEUR, HAUTEUR, 3, nuit);
  rr(g, 1, 1, LARGEUR - 2, HAUTEUR - 2, 2, melange(f.halo, "#FFFFFF", 0.55));
  const teintes = [melange(f.halo, "#FFFFFF", 0.12), f.halo, melange(f.halo, f.haut, 0.5), f.haut, melange(f.haut, f.bas, 0.6)];
  for (let y = 3; y < HAUTEUR - 3; y++)
    for (let x = 3; x < LARGEUR - 3; x++) {
      const loin = Math.hypot((x - LARGEUR / 2) / (LARGEUR / 2), (y - HAUTEUR / 2) / (HAUTEUR * 0.9)) * 3.9;
      R(g, x, y, 1, 1, teintes[Math.min(4, Math.floor(loin + TRAME[(y % 4) * 4 + (x % 4)]! / 16))]!);
    }
  const eclat = melange(f.halo, "#FFFFFF", 0.8);
  for (const [x, y, t] of ETINCELLES) {
    R(g, x - t, y, 2 * t + 1, 1, eclat);
    R(g, x, y - t, 1, 2 * t + 1, eclat);
  }
  const cases = casesDuGaulois({ ...TENUE_DE_DEPART, arme: "carnyx" });
  const nu = new Planche(GAULOIS_LARGEUR, cases.length / GAULOIS_LARGEUR);
  cases.forEach((c, i) => c && R(nu, i % GAULOIS_LARGEUR, Math.floor(i / GAULOIS_LARGEUR), 1, 1, c));
  const heraut = cerne(nu, nuit);
  // En buste : ce qui dépasse sous le liseré est coupé. À droite, le même, retourné.
  for (let y = 1; y < HAUTEUR - 3; y++)
    for (let x = 0; x < heraut.width; x++) {
      const c = heraut.couleur(x, y);
      if (!c) continue;
      g.poser(14 + x, y + 1, c);
      g.poser(LARGEUR - 15 - x, y + 1, c);
    }
  const mot = ecrireFrappe("À LA UNE", "#FFFFFF", "cerne", nuit);
  g.drawImage(mot, Math.round((LARGEUR - mot.width * 3) / 2), Math.round((HAUTEUR - mot.height * 3) / 2), mot.width * 3, mot.height * 3);
  return g;
}

export async function texteDesBandeaux(): Promise<string> {
  const lignes: string[] = [];
  for (const rarete of RARETES_DU_MARCHE) {
    const g = dessinerLeBandeau(rarete);
    const png = await sharp(Buffer.from(g.data.buffer), { raw: { width: LARGEUR, height: HAUTEUR, channels: 4 } })
      .resize(LARGEUR * CASE, HAUTEUR * CASE, { kernel: "nearest" })
      .png({ compressionLevel: 9, palette: true, dither: 0 })
      .toBuffer();
    lignes.push(`  ${JSON.stringify(rarete)}: { couleur: 0x${FONDS_DU_MARCHE[rarete].halo.slice(1)}, png: ${JSON.stringify(png.toString("base64"))} },`);
  }
  return `/**
 * Les bandeaux « À la une » du marché, un par rareté : la couleur de la barre du message, et le PNG en base64. Fichier écrit par
 * \`scripts/fabriquer-bandeaux-une.ts\` : ne pas le changer à la main.
 */
export const BANDEAUX_UNE: Readonly<Record<string, { couleur: number; png: string }>> = {
${lignes.join("\n")}
};
`;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/fabriquer-bandeaux-une.ts")) {
  const texte = await texteDesBandeaux();
  writeFileSync(FICHIER, texte);
  console.log(`${FICHIER} écrit : ${Math.round(texte.length / 1024)} Ko.`);
}
