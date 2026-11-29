/**
 * Le garde de « La main de Gaulois » (29 novembre 2026). Le pilote a vu, en ligne, l'écran du duel rester vide sur son
 * décor (« ça reste sur cet écran quand j'appuie sur duel »), sans que la panne se reproduise sur le faux serveur ni sur
 * le banc des vraies fonctions SQL. Si l'écran du duel tombe en panne en s'affichant, il ne reste plus vide : il le dit, donne
 * le détail de l'erreur (pour la retrouver) et propose de réessayer. Le garde ne change rien quand tout va bien.
 */
import type { ComponentChildren } from "preact";
import { useErrorBoundary } from "preact/hooks";
import { Px } from "../../jeu/Pixels";

export function GardeDuDuel({ children }: { children: ComponentChildren }) {
  const [erreur, reessayer] = useErrorBoundary((e: unknown) => console.error("La main de Gaulois :", e));
  if (!erreur) return <>{children}</>;
  const detail = erreur instanceof Error ? `${erreur.name} : ${erreur.message}` : String(erreur);
  return (
    <div class="jeu-panneau jeu-n9 mg-fin mg-garde" role="alert" data-testid="main-garde">
      <Px t="LE DUEL N'A PAS PU S'AFFICHER" couleur="texte" plie />
      <p class="mg-note">Réessaie. Si cela recommence, envoie une capture de cet écran : la ligne ci-dessous dit où est la panne.</p>
      <code class="mg-garde-detail">{detail.slice(0, 240)}</code>
      <button type="button" class="jeu-btn jeu-n9" onClick={reessayer} data-testid="main-garde-reessayer">
        <Px t="RÉESSAYER" couleur="encre" />
      </button>
    </div>
  );
}
