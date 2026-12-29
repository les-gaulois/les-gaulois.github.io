/** Le menu plein écran de l'en-tête (EnTete.astro) : un `<dialog>`, dont le navigateur tient le clavier, Échap et le retour du focus. */
const menu = document.querySelector<HTMLDialogElement>("#menu-du-site");
const ouvrir = document.querySelector<HTMLButtonElement>("[data-menu-ouvrir]");

ouvrir?.addEventListener("click", () => menu?.showModal());
menu?.querySelector("[data-menu-fermer]")?.addEventListener("click", () => menu.close());
// Un lien vers la page déjà ouverte (une ancre, l'accueil) ne recharge rien : le menu se referme quand même.
menu?.addEventListener("click", (e) => {
  if ((e.target as Element).closest("a")) menu.close();
});
export {};
