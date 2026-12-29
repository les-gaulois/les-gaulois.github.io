import { useEffect, useState } from "preact/hooks";
import { rechargerUneFois } from "../../lib/ecran-a-la-demande";
import { Loading } from "../compte/common";
import { Px } from "../jeu/Pixels";

/** L'écran d'une partie, chargé quand `voulu` devient vrai. `panne` : il n'est pas venu, et recharger la page n'y a rien fait. */
export function useEcranALaDemande<T>(voulu: boolean, charger: () => Promise<{ default: T }>): { Ecran: T | null; panne: boolean } {
  const [Ecran, setEcran] = useState<T | null>(null);
  const [panne, setPanne] = useState(false);
  useEffect(() => {
    if (!voulu || Ecran) return;
    let fini = false;
    setPanne(false);
    charger().then(
      (mod) => !fini && setEcran(() => mod.default),
      () => !fini && !rechargerUneFois() && setPanne(true),
    );
    return () => {
      fini = true;
    };
  }, [voulu, Ecran]);
  return { Ecran, panne };
}

/** L'attente d'un écran ; en panne, ce qui se passe et de quoi recharger la page. */
export function AttenteDeLEcran({ label, panne }: { label: string; panne: boolean }) {
  if (!panne) return <Loading label={label} />;
  return (
    <div class="ecran-panne" role="alert" data-testid="ecran-panne">
      <p>Cette partie du jeu ne s'est pas chargée. Vérifiez votre connexion, puis rechargez la page.</p>
      <button type="button" class="jeu-btn jeu-n9" onClick={() => location.reload()}>
        <Px t="Recharger" couleur="encre" dit="Recharger la page" />
      </button>
    </div>
  );
}
