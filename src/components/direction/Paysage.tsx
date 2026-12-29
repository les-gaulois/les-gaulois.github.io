import { useEffect, useRef } from "preact/hooks";
import { basePath } from "../../lib/compte/api";
import { chargerUnPaysage } from "../../lib/jeu/charger-paysage";
import { toileDuFond, type FondDuJeu, type IdDeFond } from "../../lib/jeu/fonds-du-jeu";

const charges = new Map<IdDeFond, Promise<FondDuJeu>>();
const charger = (id: IdDeFond): Promise<FondDuJeu> => {
  let p = charges.get(id);
  if (!p) {
    charges.set(id, (p = chargerUnPaysage(id, basePath())));
    p.catch(() => charges.delete(id));
  }
  return p;
};

/**
 * Le paysage du jeu derrière la Direction : un par famille de pages, de jour ou de nuit selon le thème. Décoratif. Figé par la pause de l'en-tête,
 * par « réduire les animations » et dans un onglet caché. S'il ne charge pas, le bleu marine reste.
 */
export default function Paysage({ id }: { id: IdDeFond }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const fond = useRef<FondDuJeu | null>(null);
  const monte = useRef("");
  useEffect(() => {
    let voulu = true;
    void charger(id).then(
      (f) => {
        if (!voulu) return;
        fond.current = f;
        monte.current = "";
      },
      (e: unknown) => console.error(e),
    );
    return () => {
      voulu = false;
    };
  }, [id]);
  useEffect(() => {
    const e = toile.current;
    const ctx = e?.getContext("2d");
    if (!e || !ctx) return;
    const calme = matchMedia("(prefers-reduced-motion: reduce)");
    const fige = () => document.documentElement.classList.contains("fx-off") || calme.matches || document.hidden;
    let temps = 0;
    let avant = performance.now();
    let dernier = 0;
    let souris = { x: 0, y: 0 };
    let vise = { x: 0, y: 0 };
    const bouge = (p: PointerEvent) => {
      if (p.pointerType !== "touch") vise = { x: (p.clientX / Math.max(1, innerWidth)) * 2 - 1, y: (p.clientY / Math.max(1, innerHeight)) * 2 - 1 };
    };
    addEventListener("pointermove", bouge);
    let tour = 0;
    const boucle = (t: number) => {
      tour = requestAnimationFrame(boucle);
      const dt = Math.min(100, t - avant);
      avant = t;
      const f = fond.current;
      if (!f) return;
      const sombre = document.documentElement.dataset["mode"] === "sombre";
      const cle = `${f.id}|${sombre}|${innerWidth}x${innerHeight}`;
      const arret = fige();
      if (cle === monte.current && (arret || t - dernier < 32)) {
        if (!arret) temps += dt;
        return;
      }
      if (!arret) temps += dt;
      const k = Math.min(1, dt * 0.0036);
      if (!arret) souris = { x: souris.x + (vise.x - souris.x) * k, y: souris.y + (vise.y - souris.y) * k };
      dernier = t;
      try {
        if (cle !== monte.current) {
          const { largeur, hauteur, echelle } = toileDuFond(innerWidth, innerHeight);
          Object.assign(e, { width: largeur, height: hauteur });
          Object.assign(e.style, { width: `${largeur * echelle}px`, height: `${hauteur * echelle}px` });
          ctx.imageSmoothingEnabled = false;
          f.monter({ largeur, hauteur, sombre, echelle });
          monte.current = cle;
        }
        f.dessiner(ctx, temps, souris);
      } catch (x) {
        console.error(x);
        fond.current = null;
      }
    };
    tour = requestAnimationFrame(boucle);
    return () => {
      cancelAnimationFrame(tour);
      removeEventListener("pointermove", bouge);
    };
  }, []);
  return (
    <div class="d-fond" aria-hidden="true">
      <canvas ref={toile} />
    </div>
  );
}
