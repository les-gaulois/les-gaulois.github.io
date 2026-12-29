/**
 * L'accueil en grandes scènes (maquette validée par le pilote le 29 décembre 2026). Chaque scène a son script, chargé quand
 * elle approche : le haut de la page n'attend que le sien. En pause ou avec « réduire les animations », rien ne bouge.
 */
import type { DonneesDuVoyage } from "../../lib/accueil-voyage";
import type { DonneesDeLArmee } from "../../lib/armee-accueil";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
// « Ma place dans le clan » n'est plus sur l'accueil (29 décembre 2026) : le pseudo qu'on y retenait est effacé de l'appareil.
try {
  for (const cle of ["gal-moi", "gal-moi-visite"]) localStorage.removeItem(cle);
} catch {
  // Stockage indisponible : il n'y a rien à effacer.
}
const racine = document.documentElement;
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const fige = (): boolean => racine.classList.contains("fx-off") || calme.matches;

/** Les données d'une scène, écrites par la page à la construction. */
function donnees<T>(id: string): T | null {
  const el = document.getElementById(id);
  return el ? (JSON.parse(el.textContent) as T) : null;
}

const charge = document.getElementById("charge");
if (charge) {
  const armee = fetch(charge.dataset["donnees"]!).then((r) => (r.ok ? (r.json() as Promise<DonneesDeLArmee>) : Promise.reject(new Error(`armée : ${r.status}`))));
  // Sans carte graphique, sans l'armée ou sans le script : une image de la scène, le titre et les boutons.
  Promise.all([import("./charge"), armee])
    .then(([{ lancerLaCharge }, donnees]) => lancerLaCharge({ section: charge, donnees, planche: charge.dataset["planche"]!, fige }))
    .then((lancee) => charge.classList.toggle("sans3d", !lancee))
    .catch((e: unknown) => {
      charge.classList.add("sans3d");
      console.warn("Accueil :", e);
    });
}

for (const toile of document.querySelectorAll<HTMLCanvasElement>("canvas[data-monde]")) {
  const approche = new IntersectionObserver(
    (e) => {
      if (!e.at(-1)!.isIntersecting) return;
      approche.disconnect();
      void import("./decors").then((m) => m.lancerLeDecor(toile, fige)).catch((err: unknown) => console.warn("Accueil :", err));
    },
    { rootMargin: "1000px 0px" },
  );
  approche.observe(toile.closest("section")!);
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
