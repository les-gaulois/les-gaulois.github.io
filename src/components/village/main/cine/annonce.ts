/* La page du GIF de l'annonce d'une victoire sur le boss (`src/lib/main-film.ts`), chargée seulement par le robot, dans un
   navigateur sans écran ni réseau (`scripts/film-de-la-main.ts`), jamais par le site. Elle ne dessine rien elle-même : les
   vrais plans « combinaison » et « victoire » de la cinématique (`encre.ts`), joués par le vrai Gaulois du gagnant (peint de
   guède, comme dans le jeu) et le boss battu, sous l'en-tête des images du robot. Chaque image se calcule depuis l'instant
   du plan : le film est le même à chaque fois. */
import { Rendu, toile, W, H, FW, FH, gauloisDuFilm } from "./moteur";
import { dessinerPlan, type DonneesDuFilm } from "./encre";
import type { DonneesDeLaPage, PlanDuFilm } from "../../../../lib/main-film";

let film: { d: DonneesDuFilm; r: Rendu; ecran: HTMLCanvasElement; sortie: HTMLCanvasElement; tete: HTMLImageElement } | null = null;

/** Prépare le film d'une victoire ; `enTete` : l'en-tête en PNG, à la largeur des plans. Rend la taille de l'image filmée. */
async function preparer(p: DonneesDeLaPage, enTete: string): Promise<{ largeur: number; hauteur: number }> {
  const tete = new Image();
  await new Promise<void>((ok, ko) => {
    tete.onload = () => ok();
    tete.onerror = () => ko(new Error("en-tête illisible"));
    tete.src = enTete;
  });
  if (tete.width !== W) throw new Error("en-tête d'une autre largeur que les plans");
  const d: DonneesDuFilm = {
    toi: gauloisDuFilm(p.toi, true),
    lui: gauloisDuFilm(p.lui),
    nomLui: p.nomLui,
    cartes: p.cartes,
    combinaison: p.combinaison,
    fois: p.fois,
    attaquant: 0,
    jauges: { toi: [1, 1], lui: [1, 1] },
  };
  const ecran = toile(W, H);
  film = { d, r: new Rendu(ecran, toile(FW, FH)), ecran, sortie: toile(W, tete.height + H), tete };
  return { largeur: film.sortie.width, hauteur: film.sortie.height };
}

/** L'image de ce plan à cet instant, en PNG (adresse `data:`). */
function image(plan: PlanDuFilm, t: number): string {
  if (!film) throw new Error("film non préparé");
  dessinerPlan(film.r, plan, t, film.d);
  const g = film.sortie.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.drawImage(film.tete, 0, 0);
  g.drawImage(film.ecran, 0, film.tete.height);
  return film.sortie.toDataURL("image/png");
}

(globalThis as unknown as { filmDeLaMain: unknown }).filmDeLaMain = { preparer, image };
