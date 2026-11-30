/**
 * Le film du GIF de l'annonce d'une victoire sur le boss (`src/lib/main-film.ts`), appelé par `scripts/envoyer-main.ts`.
 *
 * La page du film (`src/components/village/main/cine/annonce.ts`) est assemblée par esbuild au moment de l'envoi, puis
 * chargée dans un navigateur sans écran et sans réseau : toute requête est refusée, la page ne reçoit que des données. Le
 * Chromium de Playwright s'il est installé ; sinon le Google Chrome déjà présent sur les machines de GitHub, pour ne rien
 * télécharger à chaque passage (toutes les 5 minutes). Sans navigateur, `ouvrirLeFilm` échoue et l'image fixe part.
 *
 * Chaque image se prend à un instant fixé du plan (`imagesDuFilm`), puis sharp les réduit de moitié et les réunit en GIF :
 * le film se tourne en 2 secondes environ, la mise en GIF en prend une dizaine.
 */
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { build } from "esbuild";
import sharp from "sharp";
import { LARGEUR_DU_GIF, donneesDuFilm, imagesDuFilm } from "../src/lib/main-film";
import type { VictoireSurLeBoss } from "../src/lib/main-discord";

const PAGE_DU_FILM = "src/components/village/main/cine/annonce.ts";

export interface FilmDeLaMain {
  /** Le navigateur qui filme, pour le journal de l'Action. */
  navigateur: string;
  /** Le GIF de cette victoire ; `enTete` : l'en-tête en PNG (`enTeteDuFilm`). */
  filmer: (v: VictoireSurLeBoss, enTete: Buffer) => Promise<Buffer>;
  fermer: () => Promise<void>;
}

const premiereLigne = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split("\n")[0]!.slice(0, 160);

/**
 * Le temps laissé au lancement d'un navigateur, puis à chaque film. Au-delà, l'image fixe part ; après un film trop long,
 * le navigateur est fermé et les victoires suivantes du passage partent aussi en image fixe : l'étape (4 minutes) finit
 * toujours, et ses annonces avec.
 */
const DELAI_DU_LANCEMENT_MS = 30_000;
const DELAI_D_UN_FILM_MS = 90_000;

class DelaiDepasse extends Error {}
async function avant<T>(promesse: Promise<T>, ms: number, quoi: string): Promise<T> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<never>((_, ko) => {
    minuterie = setTimeout(() => ko(new DelaiDepasse(`${quoi} : plus de ${ms / 1000} s`)), ms);
  });
  try {
    return await Promise.race([promesse, delai]);
  } finally {
    clearTimeout(minuterie);
  }
}

async function lancer(): Promise<{ navigateur: Browser; nom: string }> {
  const essais = [
    { nom: "Chromium de Playwright", options: {} },
    { nom: "Google Chrome", options: { channel: "chrome" } },
  ];
  const refus: string[] = [];
  for (const essai of essais) {
    try {
      return { navigateur: await chromium.launch({ ...essai.options, timeout: DELAI_DU_LANCEMENT_MS }), nom: essai.nom };
    } catch (e) {
      refus.push(`${essai.nom} : ${premiereLigne(e)}`);
    }
  }
  throw new Error(`aucun navigateur (${refus.join(" ; ")})`);
}

export async function ouvrirLeFilm(root = process.cwd()): Promise<FilmDeLaMain> {
  const page = await build({
    entryPoints: [join(root, PAGE_DU_FILM)],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    write: false,
    logLevel: "silent",
  });
  const code = page.outputFiles[0]?.text;
  if (!code) throw new Error("page du film vide");
  const { navigateur, nom } = await lancer();
  try {
    const contexte = await navigateur.newContext({ viewport: { width: 640, height: 480 } });
    // Sans réseau : la page ne charge rien et n'envoie rien.
    await contexte.route("**/*", (route) => route.abort());
    await contexte.routeWebSocket(/.*/, (liaison) => void liaison.close());
    const onglet = await contexte.newPage();
    await onglet.setContent("<!doctype html><html><head><meta charset=\"utf-8\"></head><body></body></html>");
    await onglet.addScriptTag({ content: code });
    let enPanne: string | null = null;
    const tourner = async (v: VictoireSurLeBoss, enTete: Buffer): Promise<Buffer> => {
      const donnees = donneesDuFilm(v);
      if (!donnees) throw new Error("boss sans Gaulois connu");
      await onglet.evaluate(
        ([d, url]) => (globalThis as unknown as { filmDeLaMain: { preparer: (d: unknown, u: string) => Promise<unknown> } }).filmDeLaMain.preparer(d, url),
        [donnees, `data:image/png;base64,${enTete.toString("base64")}`] as const,
      );
      const images = imagesDuFilm();
      const pngs: Buffer[] = [];
      for (const im of images) {
        const url = await onglet.evaluate(
          ([plan, t]) => (globalThis as unknown as { filmDeLaMain: { image: (p: string, t: number) => string } }).filmDeLaMain.image(plan, t),
          [im.plan, im.t] as const,
        );
        pngs.push(Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
      }
      // Réduire chaque image avant de les réunir : sharp ne garde qu'une image d'un GIF déjà réuni qu'on réduit.
      const vues = await Promise.all(pngs.map((png) => sharp(png).resize({ width: LARGEUR_DU_GIF, kernel: "lanczos3" }).png().toBuffer()));
      return sharp(vues, { join: { animated: true } })
        .gif({ delay: images.map((im) => im.ms), loop: 0, effort: 7, colours: 128, dither: 0.6, interFrameMaxError: 6 })
        .toBuffer();
    };
    return {
      navigateur: nom,
      filmer: async (v, enTete) => {
        if (enPanne) throw new Error(enPanne);
        try {
          return await avant(tourner(v, enTete), DELAI_D_UN_FILM_MS, "film trop long");
        } catch (e) {
          if (e instanceof DelaiDepasse) {
            enPanne = "navigateur fermé après un film trop long";
            await navigateur.close().catch(() => undefined);
          }
          throw e;
        }
      },
      fermer: () => navigateur.close(),
    };
  } catch (e) {
    await navigateur.close().catch(() => undefined);
    throw e;
  }
}
