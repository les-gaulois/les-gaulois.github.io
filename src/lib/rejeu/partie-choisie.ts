/**
 * La partie que montre « Revoir une partie », écrite dans l'adresse (`/revoir?partie=…`). Le lecteur et la liste des parties sont
 * deux îlots de la page : choisir une partie change l'adresse et prévient les deux, sans recharger la page.
 */
export const PARTIE_CHOISIE = "gal:partie-choisie";

export const adresseDeLaPartie = (base: string, partie: string): string => `${base}/revoir?partie=${encodeURIComponent(partie)}`;

/** La partie demandée dans l'adresse, si elle a la forme d'un identifiant de partie. */
export function partieDeLAdresse(): string | null {
  const id = new URLSearchParams(window.location.search).get("partie");
  return id !== null && /^[A-Za-z0-9]{1,32}$/.test(id) ? id : null;
}

/** Au clic sur un lien vers une partie. Un clic qui demande un nouvel onglet reste au navigateur. */
export function choisirAuClic(e: MouseEvent): void {
  if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  history.pushState(null, "", (e.currentTarget as HTMLAnchorElement).href);
  window.dispatchEvent(new Event(PARTIE_CHOISIE));
}

/** Prévient à chaque partie choisie (`clic` vrai) et à chaque retour en arrière du navigateur ; rend de quoi arrêter. */
export function suivreLaPartie(prevenir: (partie: string | null, clic: boolean) => void): () => void {
  const choisie = () => prevenir(partieDeLAdresse(), true);
  const retour = () => prevenir(partieDeLAdresse(), false);
  window.addEventListener(PARTIE_CHOISIE, choisie);
  window.addEventListener("popstate", retour);
  return () => {
    window.removeEventListener(PARTIE_CHOISIE, choisie);
    window.removeEventListener("popstate", retour);
  };
}
