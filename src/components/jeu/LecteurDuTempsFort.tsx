import { useEffect, useRef, useState } from "preact/hooks";
import { adresseEnEcran } from "../../lib/rejeu/fiche-du-lecteur";
import type { TempsFort } from "../../lib/rejeu/temps-forts";

/** Sans « pret » au bout de deux minutes (partie longue à charger, lecteur pas encore déposé), l'écran passe au suivant. */
const ATTENTE_MAX_MS = 120_000;
/** Un passage dure une vingtaine de secondes en × 8 : sans « fin » au bout d'une minute de lecture, l'écran passe au suivant. */
const PASSAGE_MAX_MS = 60_000;

/**
 * Un temps fort dans le vrai replay du jeu (`gal-revoir.github.io`, celui de « Revoir une partie »), encadré en « écran »
 * (`?ecran=<étape>`, page du lecteur : `pageDuLecteur` de lecteur-jeu.ts). La page du lecteur se place seule sur le passage et
 * dit « pret » ; le hall lui dit « lecture » ou « pause » ; elle dit « fin ». Seuls comptent les messages de ce cadre-là,
 * venus de l'adresse du lecteur. Le cadre ne se voit que prêt et actif : le suivant se charge dessous, invisible. On ne peut
 * ni cliquer ni tabuler dedans : c'est un écran, la légende dit ce qu'il montre.
 */
export default function LecteurDuTempsFort({ t, actif, enLecture, onPret, onFin }: { t: TempsFort; actif: boolean; enLecture: boolean; onPret: () => void; onFin: () => void }) {
  const cadre = useRef<HTMLIFrameElement>(null);
  const [pret, setPret] = useState(false);
  const rappels = useRef({ onPret, onFin });
  rappels.current = { onPret, onFin };
  const origine = new URL(t.jeu).origin;
  useEffect(() => {
    const ecoute = (e: MessageEvent) => {
      if (e.origin !== origine || e.source !== cadre.current?.contentWindow || typeof e.data !== "object" || e.data === null) return;
      const m = (e.data as { gal?: unknown }).gal;
      if (m === "pret") {
        setPret(true);
        rappels.current.onPret();
      } else if (m === "fin") rappels.current.onFin();
    };
    window.addEventListener("message", ecoute);
    return () => window.removeEventListener("message", ecoute);
  }, [origine]);
  useEffect(() => {
    if (pret) cadre.current?.contentWindow?.postMessage({ gal: actif && enLecture ? "lecture" : "pause" }, origine);
  }, [pret, actif, enLecture, origine]);
  useEffect(() => {
    if (!actif || !enLecture) return;
    const id = window.setTimeout(() => rappels.current.onFin(), pret ? PASSAGE_MAX_MS : ATTENTE_MAX_MS);
    return () => window.clearTimeout(id);
  }, [actif, enLecture, pret]);
  return (
    <iframe
      ref={cadre}
      class={`jeu-replay-cadre ${actif && pret ? "jeu-replay-montre" : ""}`}
      src={adresseEnEcran(t.jeu, t.etape)}
      title={`Replay du jeu : ${t.de} élimine ${t.a}`}
      sandbox="allow-scripts allow-same-origin"
      referrerpolicy="no-referrer"
      loading="lazy"
      inert
      tabIndex={-1}
      aria-hidden="true"
      data-testid="hall-replay-cadre"
    />
  );
}
