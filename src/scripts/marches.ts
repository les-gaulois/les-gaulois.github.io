/** Les pierres du podium des clans poussent quand on y arrive (accueil, classement). */
const racine = document.documentElement;
const marches = document.querySelector(".ac-marches");
if (marches && !racine.classList.contains("fx-off") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  marches.setAttribute("data-attend", "");
  new IntersectionObserver((e, o) => {
    if (!e.at(-1)!.isIntersecting) return;
    o.disconnect();
    marches.setAttribute("data-attend", "vu");
  }).observe(marches);
}
export {};
