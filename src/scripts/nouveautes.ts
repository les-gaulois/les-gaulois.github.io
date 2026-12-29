/**
 * Le point des nouveautés, sur le bouton de l'en-tête et dans le menu : il s'allume quand le site a reçu
 * une mise à jour depuis le dernier coup d'œil du visiteur, et s'éteint quand il ouvre les nouveautés.
 * Seule la marque de la dernière mise à jour vue reste dans son navigateur. Sans stockage, aucun point ne s'allume.
 */
import { NOUVEAUTES_KEY, newsDot } from "../lib/nouveautes";

const marker = document.body.dataset.nouveautesMarker ?? null;
const dots = document.querySelectorAll<HTMLElement>("[data-nouveautes-dot]");
// Le bouton Menu a déjà un nom, « Ouvrir le menu » : un point allumé y devient sa description pour les lecteurs d'écran.
const described = document.querySelector<HTMLElement>("[data-nouveautes-described]");

function light(on: boolean) {
  for (const dot of dots) dot.hidden = !on;
  if (on) described?.setAttribute("aria-describedby", "nouveautes-menu-note");
  else described?.removeAttribute("aria-describedby");
}

function stored(): string | null {
  try {
    return localStorage.getItem(NOUVEAUTES_KEY);
  } catch {
    return null;
  }
}

/** Les nouveautés sont sous les yeux du visiteur : on retient la dernière, et le point s'éteint. */
function seen() {
  if (marker === null) return;
  try {
    localStorage.setItem(NOUVEAUTES_KEY, marker);
  } catch {
    // Stockage indisponible : le point ne s'allumera pas, le reste fonctionne.
  }
  light(false);
}

if (document.querySelector("[data-nouveautes-page]")) {
  seen();
} else {
  const { dot, remember } = newsDot(stored(), marker);
  if (remember) seen();
  light(dot);
}

/* Le tri par sorte, sur la page des nouveautés : les autres blocs se cachent, les retouches de cette sorte s'ouvrent. */
const choix = document.querySelector<HTMLElement>("[data-nouveautes-choix]");
if (choix) {
  const boutons = [...choix.querySelectorAll<HTMLButtonElement>("button")];
  const entrees = [...document.querySelectorAll<HTMLElement>("[data-nouveautes-page] li[data-kind]")];
  const plis = [...document.querySelectorAll<HTMLDetailsElement>("[data-testid=nouveautes-minor]")];
  const suite = document.querySelector<HTMLDetailsElement>("[data-testid=nouveautes-older]");
  /** Les jours précédents ouverts par le tri, pas par le visiteur : ils se replient au tri suivant. */
  let ouvertePourTrier = false;
  const trier = (sorte: string) => {
    if (suite && ouvertePourTrier) suite.open = false;
    ouvertePourTrier = false;
    for (const b of boutons) b.setAttribute("aria-pressed", String(b.dataset.kind === sorte));
    for (const e of entrees) e.hidden = sorte !== "" && e.dataset.kind !== sorte;
    for (const pli of plis) {
      const reste = pli.querySelector("li:not([hidden])") !== null;
      pli.hidden = !reste;
      pli.open = sorte !== "" && reste;
      // Trié, le pli ne montre qu'une partie de ses retouches : son compte ne vaudrait plus.
      pli.toggleAttribute("data-trie", sorte !== "");
    }
    // Rien de cette sorte dans les derniers jours : les jours précédents s'ouvrent.
    if (suite && !suite.open && !entrees.some((e) => !e.hidden && !suite.contains(e))) {
      suite.open = true;
      ouvertePourTrier = true;
    }
  };
  for (const b of boutons) b.addEventListener("click", () => trier(b.dataset.kind ?? ""));
  choix.hidden = false;
}
