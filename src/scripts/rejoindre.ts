/**
 * Rejoindre (maquette validée par le pilote le 29 décembre 2026) : le Gaulois gris du milieu prend ses couleurs étape après
 * étape, et le groupe choisi montre sa part de victoires. Tout est déjà écrit dans la page : le script ne fait que montrer.
 */
export {};
const racine = document.documentElement;
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const fige = (): boolean => racine.classList.contains("fx-off") || calme.matches;

const pas = document.querySelector<HTMLElement>("[data-pas]");
const toi = document.querySelector<HTMLElement>("[data-toi]");
if (pas && toi) {
  const boutons = [...pas.querySelectorAll("button")];
  const bulle = toi.querySelector("b")!;
  let n = 0;
  let choisi = false;
  let occupe = false;
  let visible = true;
  const montrer = (combien: number): void => {
    n = combien;
    boutons.forEach((b, i) => {
      b.closest("li")!.toggleAttribute("data-fait", i < n);
      b.setAttribute("aria-pressed", String(i === n - 1));
    });
    toi.style.setProperty("--n", String(n));
    toi.toggleAttribute("data-pret", n === boutons.length);
    bulle.textContent = n === boutons.length ? "Te voilà !" : "Toi";
  };
  boutons.forEach((b, i) =>
    b.addEventListener("click", () => {
      choisi = true;
      montrer(i + 1);
    }),
  );
  // Le défilé attend tant qu'on lit une étape, à la souris ou au clavier.
  pas.addEventListener("pointerenter", () => (occupe = true));
  pas.addEventListener("pointerleave", () => (occupe = false));
  pas.addEventListener("focusin", () => (occupe = true));
  pas.addEventListener("focusout", () => (occupe = false));
  new IntersectionObserver(([e]) => (visible = e!.isIntersecting)).observe(toi);
  montrer(fige() ? boutons.length : 0);
  setInterval(() => {
    if (choisi) return;
    if (fige()) {
      if (n !== boutons.length) montrer(boutons.length);
    } else if (visible && !occupe && !document.hidden) montrer((n + 1) % (boutons.length + 1));
  }, 1700);
}

const groupe = document.querySelector<HTMLElement>("[data-groupe]");
if (groupe) {
  const boutons = [...groupe.querySelectorAll<HTMLButtonElement>("button[data-n]")];
  const montrer = (k: number): void => {
    for (const t of groupe.querySelectorAll<HTMLElement>("[data-de]")) t.hidden = k < Number(t.dataset.de) || k > Number(t.dataset.a);
    for (const b of boutons) {
      b.toggleAttribute("data-la", Number(b.dataset.n) <= k);
      b.setAttribute("aria-pressed", String(Number(b.dataset.n) === k));
    }
  };
  for (const b of boutons) {
    b.addEventListener("click", () => montrer(Number(b.dataset.n)));
    b.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse") montrer(Number(b.dataset.n));
    });
  }
}
