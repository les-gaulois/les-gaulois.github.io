/**
 * Les décors animés des cartes et du classement (accueil, 29 décembre 2026) : le monde de « Mon Gaulois », en cases entières, calé sur
 * les lignes où marchent les porteurs et où se posent les pierres du podium. En pause, une image arrêtée.
 */
import { chargerLesScenes } from "../../components/jeu/HallVivant";
import { arene, parade, pierreDeMarche, type Anime } from "../../lib/jeu/scenes/monde-de-l-accueil";
import type { Pinceau } from "../../lib/jeu/scenes/types";

export function lancerLeDecor(toile: HTMLCanvasElement, fige: () => boolean): void {
  const section = toile.closest("section")!;
  const x: Pinceau = toile.getContext("2d")!;
  const quoi = toile.dataset["monde"];
  let anime: Anime | null = null;
  let [cle, t, visible, dernier, tour] = ["", 4, false, 0, 0];
  const peindre = (): void => {
    if (!anime) return;
    x.imageSmoothingEnabled = false;
    anime(x, t);
  };
  const monter = async (): Promise<void> => {
    const l = section.clientWidth;
    const h = section.clientHeight;
    const e = l < 760 ? 2 : Math.max(3, Math.round(l / 560));
    const haut = section.getBoundingClientRect().top;
    const lignes = [...section.querySelectorAll<HTMLElement>("[data-sol]")].map((s) => {
      const r = s.getBoundingClientRect();
      return Math.round(((s.dataset["sol"] === "haut" ? r.top : r.bottom) - haut) / e);
    });
    const neuve = [l, h, e, ...lignes].join();
    if (neuve === cle || l < 2 || lignes.length === 0) return;
    cle = neuve;
    const [W, H] = [Math.ceil(l / e), Math.ceil(h / e)];
    const { jeux } = await chargerLesScenes();
    if (cle !== neuve) return;
    const suivant = quoi === "arene" ? arene(W, H, lignes[0]!, lignes[1]!, jeux.G2.passant) : parade(W, H, lignes);
    toile.width = W;
    toile.height = H;
    toile.style.width = `${W * e}px`;
    toile.style.height = `${H * e}px`;
    anime = suivant;
    peindre();
  };
  const boucle = (n: number): void => {
    if (!visible || fige() || document.hidden) {
      tour = 0;
      return;
    }
    const d = Math.min(0.1, (n - dernier) / 1000);
    if (d >= 0.032) {
      dernier = n;
      t += d;
      peindre();
    }
    tour = requestAnimationFrame(boucle);
  };
  const regler = (): void => {
    if (!tour) tour = requestAnimationFrame(boucle);
  };
  let attente = 0;
  new ResizeObserver(() => {
    clearTimeout(attente);
    attente = window.setTimeout(() => void monter(), 120);
  }).observe(section);
  new IntersectionObserver((en) => {
    visible = en.at(-1)!.isIntersecting;
    regler();
  }).observe(section);
  new MutationObserver(regler).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", regler);
  if (quoi === "arene") for (const g of ["or", "bleu", "rouge"] as const) section.style.setProperty(`--pierre-${g}`, `url(${pierreDeMarche(g).toDataURL()})`);
  void monter();
}
