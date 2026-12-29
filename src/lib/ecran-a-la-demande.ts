/**
 * Un écran du jeu chargé à l'ouverture de sa partie (29 décembre 2026, « l'ouverture du casino reste figée ») : chaque mise
 * en ligne change le nom des fichiers et retire les anciens. Une page ouverte avant ne trouve donc plus ses écrans : elle se
 * recharge d'elle-même, à la même adresse. Une seule fois par minute, et jamais hors ligne : sinon l'écran le dit.
 */
export const CLE_DU_RECHARGEMENT = "gal-ecran-recharge";
export const ENTRE_DEUX_RECHARGEMENTS = 60_000;

/** Faut-il recharger la page ? `dernier` : ce qui est noté du rechargement d'avant (`null` : aucun). */
export function fautIlRecharger(maintenant: number, dernier: string | null, enLigne: boolean): boolean {
  if (!enLigne) return false;
  const avant = Number(dernier ?? NaN);
  return !(Number.isFinite(avant) && Math.abs(maintenant - avant) < ENTRE_DEUX_RECHARGEMENTS);
}

/** Recharge la page si c'est permis ; `false` sinon : à l'écran de dire la panne. */
export function rechargerUneFois(): boolean {
  try {
    if (!fautIlRecharger(Date.now(), sessionStorage.getItem(CLE_DU_RECHARGEMENT), navigator.onLine)) return false;
    sessionStorage.setItem(CLE_DU_RECHARGEMENT, String(Date.now()));
  } catch {
    // Sans stockage, rien ne retient d'avoir déjà rechargé : la page pourrait tourner en rond.
    return false;
  }
  location.reload();
  return true;
}
