/** Le message en cours d'écriture : gardé d'une page à l'autre, et dans ce navigateur jusqu'à la déconnexion. */
import { useEffect, useState } from "preact/hooks";
import { MESSAGE_DRAFT_KEY } from "../../lib/compte/api";
import { draftOfMessage, messageBody } from "../../lib/compte/discord-message";
import { estVide, pageBlanche, type Brouillon, type MessageParti } from "../../lib/compte/direction-messages";

function lireLeStockage(): Brouillon {
  try {
    const x = JSON.parse(localStorage.getItem(MESSAGE_DRAFT_KEY) ?? "null") as Record<string, unknown> | null;
    // Un brouillon de l'ancienne page (sans `v`) nommait un réglage du robot, pas un salon : son texte se reprend quand même.
    if (x && typeof x === "object" && x["message"]) {
      const salon = typeof x["canal"] === "string" ? x["canal"] : "";
      return { draft: { ...draftOfMessage(x["message"], salon), thread: "" }, vocal: typeof x["vocal"] === "string" ? x["vocal"] : "", discord: x["discord"] !== false, site: x["site"] === true };
    }
  } catch {
    // Stockage refusé ou illisible : on part d'une page blanche.
  }
  return pageBlanche();
}
function garder(b: Brouillon): void {
  try {
    if (estVide(b)) localStorage.removeItem(MESSAGE_DRAFT_KEY);
    else localStorage.setItem(MESSAGE_DRAFT_KEY, JSON.stringify({ v: 2, canal: b.draft.salon, vocal: b.vocal, discord: b.discord, site: b.site, message: messageBody(b.draft, () => null) }));
  } catch {
    // Stockage refusé : le message vit dans la page.
  }
}

interface Etat {
  b: Brouillon;
  /** Le message qu'on corrige, et ce qu'on écrivait avant. */
  modif: MessageParti | null;
  avant: Brouillon | null;
}
let etat: Etat | null = null;
const suivi = new Set<() => void>();
let minuterie: ReturnType<typeof setTimeout> | undefined;
const lire = (): Etat => (etat ??= { b: lireLeStockage(), modif: null, avant: null });
const poser = (x: Etat) => {
  etat = x;
  clearTimeout(minuterie);
  minuterie = setTimeout(() => garder(x.avant ?? x.b), 400);
  for (const f of suivi) f();
};
/** Un autre compte sur la même page : pas le brouillon de l'ancien. */
export function oublierLAtelier(): void {
  clearTimeout(minuterie);
  etat = null;
}
export const atelier = {
  lire,
  changer: (f: (b: Brouillon) => Brouillon) => poser({ ...lire(), b: f(lire().b) }),
  /** Commence un nouveau message d'après un autre. Rend de quoi revenir en arrière. */
  reprendre: (b: Brouillon): (() => void) => {
    const av = lire();
    poser({ b, modif: null, avant: null });
    return () => poser(av);
  },
  modifier: (m: MessageParti, b: Brouillon) => poser({ b, modif: m, avant: lire().avant ?? lire().b }),
  /** Fini de corriger : on retrouve ce qu'on écrivait. */
  laisser: () => poser({ b: lire().avant ?? pageBlanche(), modif: null, avant: null }),
};
export function useAtelier(): Etat {
  const [, redessiner] = useState(0);
  useEffect(() => {
    const f = () => redessiner((x) => x + 1);
    suivi.add(f);
    return () => void suivi.delete(f);
  }, []);
  return lire();
}
