/**
 * Les plaques des nouveautés de « Mon Gaulois » (PlaquesDeNouveautes.astro) : montre celles parues depuis la dernière mise à
 * jour vue dans ce navigateur, et retient celles qu'il a fermées ou suivies. Sans stockage, rien ne
 * se montre. Rien ne quitte l'appareil.
 */
import { NOUVEAUTES_KEY, PLAQUES_KEY, plaqueAMontrer } from "../lib/nouveautes";

const boite = document.querySelector<HTMLElement>("[data-plaques]");
const plaques = [...(boite?.querySelectorAll<HTMLElement>("[data-plaque]") ?? [])];
const marqueDe = (plaque: HTMLElement): string => plaque.dataset.plaque ?? "";

function lire(cle: string): string | null {
  try {
    return localStorage.getItem(cle);
  } catch {
    return null;
  }
}

/** Range des plaques et les retient. Seules les marques encore écrites dans la page sont gardées : la note ne grossit pas. */
function ranger(aRanger: HTMLElement[]) {
  const fermees = new Set((lire(PLAQUES_KEY) ?? "").split(" "));
  for (const plaque of aRanger) {
    plaque.hidden = true;
    fermees.add(marqueDe(plaque));
  }
  if (boite) boite.hidden = plaques.every((p) => p.hidden);
  try {
    localStorage.setItem(PLAQUES_KEY, plaques.map(marqueDe).filter((m) => fermees.has(m)).join(" "));
  } catch {
    // Stockage indisponible : elles sont rangées pour cette page.
  }
}

if (boite) {
  const vue = lire(NOUVEAUTES_KEY);
  const fermees = lire(PLAQUES_KEY);
  const montrees = plaques.filter((plaque) => plaqueAMontrer(marqueDe(plaque), vue, fermees));
  montrees.forEach((plaque, rang) => {
    plaque.style.setProperty("--rang", String(rang));
    plaque.hidden = false;
  });
  boite.hidden = montrees.length === 0;

  // Au clavier, le focus passe à la plaque suivante, ou au logo du jeu, au lieu de se perdre avec celle qui part.
  const versLaSuite = () => (montrees.find((p) => !p.hidden)?.querySelector<HTMLElement>("button") ?? document.querySelector<HTMLElement>("[data-jeu-logo]"))?.focus();
  boite.addEventListener("click", (e) => {
    const cible = e.target as Element;
    const plaque = cible.closest<HTMLElement>("[data-plaque]");
    if (!plaque) return;
    // Suivie, elle est lue ; les autres attendent le retour au hall.
    if (cible.closest("a")) return ranger([plaque]);
    if (!cible.closest("button")) return;
    const avaitLeFocus = plaque.contains(document.activeElement);
    ranger([plaque]);
    if (avaitLeFocus) versLaSuite();
  });
  boite.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    ranger(montrees);
    versLaSuite();
  });
}
