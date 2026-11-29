import { useEffect, useRef, useState } from "preact/hooks";
import { adresseEnEcran } from "../../lib/rejeu/fiche-du-lecteur";
import type { TempsFort } from "../../lib/rejeu/temps-forts";

/**
 * Sans « pret » au bout de trois minutes (partie très longue à calculer, lecteur pas encore déposé), l'écran passe au suivant.
 * L'avance rapide se voit pendant ce temps.
 */
const ATTENTE_MAX_MS = 180_000;
/** Un passage dure une vingtaine de secondes en × 8 : sans « fin » au bout d'une minute de lecture, l'écran passe au suivant. */
const PASSAGE_MAX_MS = 60_000;

/** Où en est le cadre : rien encore, une image (la partie se calcule, l'avance rapide peut jouer), le passage prêt. */
export type EtatDuCadre = "rien" | "image" | "pret";

/**
 * Un temps fort dans le vrai replay du jeu (`gal-revoir.github.io`, celui de « Revoir une partie »), encadré en « écran »
 * (`?ecran=<étape>`, page du lecteur : `pageDuLecteur` de lecteur-jeu.ts). La page du lecteur dit « image » dès qu'elle a le
 * début de la partie, puis « pret » une fois placée seule sur le passage ; le hall lui dit « lecture » ou « pause » ; elle dit
 * « fin », puis « garde » quand toute la partie est calculée (le navigateur la garde pour la prochaine visite). Seuls comptent
 * les messages de ce cadre-là, venus de l'adresse du lecteur. Le cadre ne se voit qu'actif, et sur l'exploit, ou en avance
 * rapide quand l'image peut bouger (pas à l'arrêt : l'étape 0 sous la légende de l'exploit tromperait) ; le suivant se charge
 * dessous, invisible. On ne peut ni cliquer ni tabuler dedans : c'est un écran, la légende dit ce qu'il montre.
 */
export default function LecteurDuTempsFort({
  t,
  actif,
  enLecture,
  onEtat,
  onFin,
  onGarde,
}: {
  t: TempsFort;
  actif: boolean;
  enLecture: boolean;
  onEtat: (e: EtatDuCadre) => void;
  onFin: () => void;
  onGarde: () => void;
}) {
  const cadre = useRef<HTMLIFrameElement>(null);
  const [etat, setEtat] = useState<EtatDuCadre>("rien");
  const rappels = useRef({ onEtat, onFin, onGarde });
  rappels.current = { onEtat, onFin, onGarde };
  const origine = new URL(t.jeu).origin;
  useEffect(() => {
    const ecoute = (e: MessageEvent) => {
      if (e.origin !== origine || e.source !== cadre.current?.contentWindow || typeof e.data !== "object" || e.data === null) return;
      const m = (e.data as { gal?: unknown }).gal;
      if (m === "image" || m === "pret") {
        setEtat((avant) => (avant === "pret" ? avant : m));
        rappels.current.onEtat(m);
      } else if (m === "fin") rappels.current.onFin();
      else if (m === "garde") rappels.current.onGarde();
    };
    window.addEventListener("message", ecoute);
    return () => window.removeEventListener("message", ecoute);
  }, [origine]);
  useEffect(() => {
    if (etat !== "rien") cadre.current?.contentWindow?.postMessage({ gal: actif && enLecture ? "lecture" : "pause" }, origine);
  }, [etat, actif, enLecture, origine]);
  const pret = etat === "pret";
  useEffect(() => {
    if (!actif || !enLecture) return;
    const id = window.setTimeout(() => rappels.current.onFin(), pret ? PASSAGE_MAX_MS : ATTENTE_MAX_MS);
    return () => window.clearTimeout(id);
  }, [actif, enLecture, pret]);
  return (
    <iframe
      ref={cadre}
      class={`jeu-replay-cadre ${actif && (pret || (etat === "image" && enLecture)) ? "jeu-replay-montre" : ""}`}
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
