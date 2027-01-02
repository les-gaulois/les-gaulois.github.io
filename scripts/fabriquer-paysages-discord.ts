/**
 * Range les huit paysages du jeu (`public/paysages/*.js`), de jour et de nuit, pour les images du robot Discord :
 *   npx tsx scripts/fabriquer-paysages-discord.ts
 * Le robot ne sait pas faire tourner ces dessins : il lui faut des vues toutes faites. Chaque fichier de `public/salons/`
 * garde une palette de 128 couleurs et 13 vues de 400 cases sur 238, la première entière, les autres réduites à ce qui
 * change (`supabase/functions/code-discord/atelier/paysage.ts`, qui les relit). Le soleil et ses rayons n'y sont pas
 * (choix du pilote, 29 décembre 2026) ; la lune, si. À relancer seulement quand un paysage change : Chromium de Playwright.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { reduire } from "../supabase/functions/code-discord/atelier/couleurs";
import { COULEURS_DU_PAYSAGE, ecrirePaysage, PAYSAGE } from "../supabase/functions/code-discord/atelier/paysage";

const { largeur: W, hauteur: H, vues: N } = PAYSAGE;
const DOSSIER = "public/paysages";
const SORTIE = "public/salons";

/** Le même dessin, sans soleil ni halo ; de nuit, la lune reste. */
function sansSoleil(js: string, nuit: boolean): string {
  let s = js
    .replaceAll("else if (d <= r + halo)", "else if (false)")
    .replaceAll("lueur(ciel, ax, ay", "(() => {})(ciel, ax, ay");
  if (nuit) return s;
  s = s
    .replaceAll("y < hw * 0.92; y += 2", "y < 0; y += 2")
    .replaceAll("for (let y = ay - 40;", "for (let y = 1e9;")
    .replaceAll("for (let y = ay - 34;", "for (let y = 1e9;")
    .replaceAll("ciel.disque(ax", "(() => {})(ax")
    .replace(/for \(let y = Math\.floor\(ay - /g, "for (let y = 1e9 + Math.floor(ay - ")
    .replace(
      /for \(let y = -(\w+); y <= \1; y\+\+\) for \(let x = -\1; x <= \1; x\+\+\) \{([^\n]*ciel[^\n]*a[xy])/g,
      "for (let y = 1e9; y < 0; y++) for (let x = 0; x < 0; x++) {$2",
    );
  return s;
}

interface Fond {
  monter(o: { largeur: number; hauteur: number; sombre: boolean; echelle: number; sansAstre: boolean }): void;
  dessiner(x: unknown, t: number, souris: { x: number; y: number }): void;
}

mkdirSync(SORTIE, { recursive: true });
const navigateur = await chromium.launch();
const aFaire = readdirSync(DOSSIER)
  .filter((f) => /^p[1-8]-.*\.js$/.test(f))
  .flatMap((f) => [
    { f, nuit: false },
    { f, nuit: true },
  ]);
await Promise.all(
  [0, 1, 2].map(async () => {
    for (let q = aFaire.shift(); q; q = aFaire.shift()) {
      const page = await navigateur.newPage();
      await page.setContent("<p>");
      await page.addScriptTag({ content: sansSoleil(readFileSync(`${DOSSIER}/${q.f}`, "utf8"), q.nuit) });
      const vues: Buffer[] = [];
      for (let i = 0; i < N; i++) {
        const url = await page.evaluate(
          ([w, h, nuit, t]) => {
            const fond = (window as unknown as { FONDS: Fond[] }).FONDS[0]!;
            if (t === 9000) fond.monter({ largeur: w, hauteur: h, sombre: nuit === 1, echelle: 3, sansAstre: true });
            const toile = Object.assign(document.createElement("canvas"), { width: w, height: h });
            const x = toile.getContext("2d", { willReadFrequently: true })!;
            x.imageSmoothingEnabled = false;
            fond.dessiner(x, t, { x: 0, y: 0 });
            return toile.toDataURL("image/png");
          },
          [W, H, q.nuit ? 1 : 0, 9000 + i * 150] as const,
        );
        vues.push(await sharp(Buffer.from(url.split(",")[1]!, "base64")).removeAlpha().raw().toBuffer());
      }
      await page.close();
      // Une seule palette pour les 13 vues.
      const { couleurs, points } = reduire(Buffer.concat(vues), COULEURS_DU_PAYSAGE);
      const nom = `${q.f.slice(0, 2)}${q.nuit ? "n" : "j"}`;
      const fichier = ecrirePaysage(couleurs, Array.from({ length: N }, (_, i) => points.subarray(i * W * H, (i + 1) * W * H)));
      writeFileSync(`${SORTIE}/${nom}.bin`, fichier);
      console.log(nom, `${Math.round(fichier.length / 1024)} Ko`, `${couleurs.length} couleurs`);
    }
  }),
);
await navigateur.close();
