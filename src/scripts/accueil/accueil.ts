/**
 * L'accueil en grandes scènes (maquette validée par le pilote le 29 décembre 2026). Chaque scène a son script, chargé quand
 * elle approche : le haut de la page n'attend que le sien. En pause ou avec « réduire les animations », rien ne bouge.
 */
import type { DonneesDuVoyage } from "../../lib/accueil-voyage";
import type { GauloisDeLArene } from "../../lib/accueil-scenes";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const racine = document.documentElement;
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const fige = (): boolean => racine.classList.contains("fx-off") || calme.matches;

/** Les données d'une scène, écrites par la page à la construction. */
function donnees<T>(id: string): T | null {
  const el = document.getElementById(id);
  return el ? (JSON.parse(el.textContent) as T) : null;
}

if (document.getElementById("conquete")) {
  const partie = fetch(`${BASE}/accueil/partie.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`partie : ${r.status}`))));
  // Sans la partie ou sans le script, le titre écrit et l'image restent : rien ne manque à lire.
  Promise.all([import("./conquete"), partie])
    .then(([{ lancerLaConquete }, p]) => lancerLaConquete({ gaulois: donnees<GauloisDeLArene[]>("gaulois-de-l-arene") ?? [], partie: p, base: BASE, fige }))
    .catch((e: unknown) => console.warn("Accueil :", e));
}

const voyage = document.getElementById("voyage") ?? document.getElementById("venir");
const chiffres = donnees<DonneesDuVoyage>("donnees-du-voyage");
if (voyage && chiffres) {
  const approche = new IntersectionObserver(
    (e) => {
      if (!e.at(-1)!.isIntersecting) return;
      approche.disconnect();
      void import("./voyage-defile").then((m) => m.lancerLeVoyage({ donnees: chiffres, base: BASE, fige })).catch((err: unknown) => {
        // Sans le script, les scènes se lisent à la suite.
        document.getElementById("voyage")?.setAttribute("data-plat", "");
        console.warn("Accueil :", err);
      });
    },
    { rootMargin: "1200px 0px" },
  );
  approche.observe(voyage);
}

// Les pierres du podium poussent quand on y arrive.
const marches = document.querySelector(".ac-marches");
if (marches && !fige()) {
  marches.setAttribute("data-attend", "");
  new IntersectionObserver((e, o) => {
    if (!e.at(-1)!.isIntersecting) return;
    o.disconnect();
    marches.setAttribute("data-attend", "vu");
  }).observe(marches);
}
