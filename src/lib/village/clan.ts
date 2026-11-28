/**
 * Les calculs des parties du clan de « Mon Gaulois » (28 novembre 2026, venues du QG) : « Appel », « Pari », « Conseil ».
 * Les écrans sont dans src/components/village/clan/ ; ici, ce qui se teste sans eux.
 */
import type { PlanHour } from "../compte/outils";
import type { Face, QgEvent } from "../compte/qg";

/** La clé d'un nom, pour retrouver un Gaulois : sans espaces autour, casse ignorée. */
export const cleDuNom = (nom: string): string => nom.trim().toLocaleLowerCase("fr");

/**
 * Les Gaulois de la vitrine, par nom. Un nom porté par deux comptes en est écarté : les deux montrent une silhouette,
 * jamais le Gaulois de l'autre (le nom du site n'est unique nulle part, comme les pseudos de `memberFacesOf`).
 */
export function parNomSansDouble<T extends { nom: string }>(liste: readonly T[]): Map<string, T> {
  const vus = new Map<string, number>();
  for (const g of liste) vus.set(cleDuNom(g.nom), (vus.get(cleDuNom(g.nom)) ?? 0) + 1);
  return new Map(liste.filter((g) => vus.get(cleDuNom(g.nom)) === 1).map((g) => [cleDuNom(g.nom), g] as const));
}

/** Des noms en une phrase : « Tarvos, Belen et Ogmios », « Tarvos, Belen, Ogmios et 3 autres ». */
export function nomsEnPhrase(noms: readonly string[], n: number, auPlus = 3): string {
  const montres = noms.slice(0, auPlus);
  const autres = n - montres.length;
  if (montres.length === 0) return `${n} Gaulois`;
  if (autres > 0) return `${montres.join(", ")} et ${autres} ${autres > 1 ? "autres" : "autre"}`;
  return montres.length === 1 ? montres[0]! : `${montres.slice(0, -1).join(", ")} et ${montres.at(-1)}`;
}

/** Le visage du membre connecté, tel que le serveur le mettra : son nom de la vitrine, sans photo. `null` : sans nom. */
export const monVisage = (nom: string | null): Face | null => (nom ? { name: nom, role: "member", avatar: null } : null);

/**
 * Son heure de jeu déplacée, tout de suite à l'écran, avant la réponse du serveur : elle quitte `avant` et va à `vers`
 * (`null` : aucune). Son Gaulois quitte l'ancienne heure et paraît devant, à la nouvelle ; une heure vide disparaît.
 */
export function deplacerMonHeure(heures: readonly PlanHour[], avant: string | null, vers: string | null, moi: Face | null): PlanHour[] {
  const copie = heures.map((h) => ({ ...h, faces: moi ? h.faces.filter((f) => f.name !== moi.name) : [...h.faces] }));
  const ajuster = (at: string, d: number): void => {
    const h = copie.find((x) => x.at === at);
    if (h) {
      h.count = Math.max(0, h.count + d);
      if (d > 0 && moi) h.faces = [moi, ...h.faces];
    } else if (d > 0) copie.push({ at, count: d, faces: moi ? [moi] : [] });
  };
  if (avant) ajuster(avant, -1);
  if (vers) ajuster(vers, 1);
  return copie.filter((h) => h.count > 0).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** « Je viens » ou son retrait, tout de suite à l'écran : le nombre, son choix et son Gaulois, devant les autres. */
export function basculerMaVenue(evenement: QgEvent, moi: Face | null): QgEvent {
  const sans = moi ? evenement.faces.filter((f) => f.name !== moi.name) : evenement.faces;
  const faces = !evenement.mine && moi ? [moi, ...sans] : sans;
  return { ...evenement, mine: !evenement.mine, going: Math.max(0, evenement.going + (evenement.mine ? -1 : 1)), faces };
}
