/**
 * Le GIF de l'annonce d'une victoire sur le boss (« La main de Gaulois », 30 novembre 2026). Le pilote a validé sa maquette
 * (« Oui, construis-le ») : la plus belle combinaison au style de la cinématique « Encre et éclats », à la place de l'image
 * fixe (`main-image.ts`), qui reste en secours.
 *
 * Le GIF : l'en-tête des images du robot (`enTeteDuFilm`, les manches dans le titre), puis deux vrais plans de la
 * cinématique du duel (`src/components/village/main/cine/`), joués par le vrai Gaulois du gagnant et le boss battu, montré
 * comme dans la cinématique du jeu (`adversaireDuDuel` : son Gaulois unique seul) :
 * - la combinaison : ses vraies cartes qui tombent, son nom au pinceau, et dans les rayons d'or son score (« SCORE 342 »),
 *   parce que l'annonce n'a pas le multiplicateur que le jeu y écrit ;
 * - la victoire : son Gaulois devant le boss à genoux.
 * La première image est la combinaison finie, tenue une seconde : on la voit quand les GIF ne s'animent pas. Aucun éclair
 * (le plan du coup n'y est pas). Rien que ce que l'annonce sait déjà (`VictoireSurLeBoss`) : ni solde ni gain. Le nom et la
 * rareté de chaque carte et la manche de la combinaison restent dans la description lue aux lecteurs d'écran.
 *
 * Ici, ce qui se calcule sans navigateur : les images du film, les données de la page, le nom du fichier. Le film se tourne
 * dans un navigateur sans écran ni réseau (`scripts/film-de-la-main.ts`), pendant l'envoi (`scripts/envoyer-main.ts`).
 */
import { TENUE_NUE, modeleDuGaulois, type Emplacement, type Tenue } from "../../supabase/functions/code-discord/gaulois";
import { DUREES_DES_PLANS, HAUTEUR_DU_PLAN, LARGEUR_DU_PLAN, adversaireDuDuel } from "./village/cinematique-du-duel";
import { nomDeLaCombinaisonDe, type VictoireSurLeBoss } from "./main-discord";

/** La hauteur de l'en-tête du GIF (`enTeteDuFilm` de `main-image.ts`), au-dessus des plans de la cinématique (1 280 × 720). */
export const HAUTEUR_DE_L_EN_TETE_DU_FILM = 124;

/** Une image toutes les 60 millisecondes : un GIF compte en centièmes de seconde. */
export const PAS_DU_FILM_MS = 60;
/** La combinaison finie, première image du GIF, reste une seconde. */
export const TENUE_DE_LA_COMBINAISON_MS = 1000;
/** La victoire dure 3,4 secondes (2,6 dans le jeu, qui la coupe pour reprendre le duel) : les confettis finissent de tomber. */
export const DUREE_DE_LA_VICTOIRE_MS = 3400;
/** Le GIF : la moitié de l'image filmée (l'en-tête et un plan), que Discord montre dans 550 × 350. */
export const LARGEUR_DU_GIF = LARGEUR_DU_PLAN / 2;
export const HAUTEUR_DU_GIF = (HAUTEUR_DE_L_EN_TETE_DU_FILM + HAUTEUR_DU_PLAN) / 2;
/** Au-delà, l'image fixe part à sa place : Discord refuse un fichier de plus de 10 Mo. Le GIF pèse environ 3 Mo. */
export const POIDS_MAX_DU_GIF = 8 * 1024 * 1024;

export type PlanDuFilm = "combinaison" | "victoire";
/** Une image : le plan, l'instant du plan où elle est prise, et combien de temps elle reste à l'écran. */
export interface ImageDuFilm {
  plan: PlanDuFilm;
  t: number;
  ms: number;
}

/** La combinaison finie, tenue ; la victoire ; la combinaison, qui revient à la première image quand le GIF recommence. */
export function imagesDuFilm(): ImageDuFilm[] {
  const fin = DUREES_DES_PLANS.combinaison;
  const images: ImageDuFilm[] = [{ plan: "combinaison", t: fin, ms: TENUE_DE_LA_COMBINAISON_MS }];
  for (let t = 0; t < DUREE_DE_LA_VICTOIRE_MS; t += PAS_DU_FILM_MS) images.push({ plan: "victoire", t, ms: PAS_DU_FILM_MS });
  for (let t = 0; t < fin; t += PAS_DU_FILM_MS) images.push({ plan: "combinaison", t, ms: PAS_DU_FILM_MS });
  return images;
}
export const dureeDuFilm = (images: readonly ImageDuFilm[]): number => images.reduce((s, i) => s + i.ms, 0);

/** Ce que la page du film reçoit (`cine/annonce.ts`) : des données seulement, jamais de code. */
export interface DonneesDeLaPage {
  /** Le Gaulois du gagnant, sa tenue de l'annonce. */
  toi: Tenue;
  /** Le boss battu : son Gaulois unique seul, comme dans la cinématique du jeu (`adversaireDuDuel`). */
  lui: Tenue;
  nomLui: string;
  cartes: { emp: Emplacement; id: string }[];
  /** Le nom de la combinaison et le mot des rayons d'or, en capitales, comme dans le jeu. */
  combinaison: string;
  fois: string;
}

/** Les données de la page pour cette victoire ; `null` si le boss n'a pas de corps connu : l'image fixe part alors. */
export function donneesDuFilm(v: VictoireSurLeBoss): DonneesDeLaPage | null {
  // Sans corps connu, `adversaireDuDuel` rend la tenue donnée en secours : ici, une tenue sans Gaulois unique.
  const boss = adversaireDuDuel({ id: v.boss, titre: v.titre }, TENUE_NUE);
  if (!modeleDuGaulois(boss.tenue) || v.belle.cartes.length === 0) return null;
  return {
    toi: v.vainqueur.tenue,
    lui: boss.tenue,
    nomLui: boss.nom,
    cartes: v.belle.cartes.map((c) => ({ emp: c.emplacement, id: c.objet })),
    combinaison: nomDeLaCombinaisonDe(v).toLocaleUpperCase("fr"),
    fois: `SCORE ${v.belle.score}`,
  };
}

export const fichierDuFilm = (v: Pick<VictoireSurLeBoss, "id">): string => `main-${v.id}.gif`;
