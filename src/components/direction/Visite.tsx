import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Tenue } from "../../lib/gaulois";
import { B, Gau } from "./kit";

const CLE = "gal-direction-visite";
/** La visite ne vient seule qu'une fois par navigateur, pour un officier. */
export function doitVisiter(): boolean {
  try {
    if (localStorage.getItem(CLE) === "vue") return false;
    localStorage.setItem(CLE, "vue");
    return true;
  } catch {
    return false;
  }
}

/** La visite d'arrivée : quatre étapes, chacune à côté de ce qu'elle montre. */
export default function Visite({ rang, etroit, tenue, onFin }: { rang: number; nom: string; etroit: boolean; tenue: Tenue | null; onFin: () => void }) {
  const etapes: [string, string, string][] = [
    ["Répondre aux demandes", `C'est dans « ${etroit ? "Membres" : "Les membres"} ». Vérifiez que c'est la bonne personne, puis validez ou refusez.`, "#d-n-membres"],
    ["Publier", "Messages, soirées, sondages et Gaulois de la semaine.", "#d-n-publier"],
    ["Trouver de l'aide", "Chaque page a son bouton « Aide ». Celui de « À faire » relance aussi cette visite.", "[data-aide]"],
    [
      `Vous êtes ${rang >= 4 ? "fondateur" : rang === 3 ? "admin" : "officier"}`,
      rang >= 4
        ? "Vous pouvez tout faire. Vous seul nommez un admin."
        : rang === 3
          ? "En plus de ce que fait un officier : suspendre, changer les rôles, écrire sur Discord et régler les prix. Seul le fondateur nomme un admin."
          : "Vous répondez aux demandes et vous publiez sur l'accueil. Suspendre, changer un rôle et écrire sur Discord reviennent aux admins.",
      ".d-moi",
    ],
  ];
  const [n, setN] = useState(0);
  const boite = useRef<HTMLElement>(null);
  const [titre, texte, cible] = etapes[n]!;
  const fin = n === etapes.length - 1;
  const finir = () => {
    onFin();
    document.querySelector<HTMLElement>(".d-app h1")?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    const placer = () => {
      const v = boite.current;
      const e = document.querySelector(cible);
      if (!v || !e) return;
      v.removeAttribute("style");
      if (etroit) return;
      const r = e.getBoundingClientRect();
      const aCote = r.right + 20 + v.offsetWidth < innerWidth;
      Object.assign(v.style, {
        left: `${aCote ? r.right + 20 : r.right - v.offsetWidth}px`,
        top: `${Math.max(8, Math.min(aCote ? r.top : r.bottom + 14, innerHeight - v.offsetHeight - 8))}px`,
        bottom: "auto",
        right: "auto",
      });
    };
    document.querySelector(cible)?.classList.add("d-vise");
    placer();
    boite.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    addEventListener("scroll", placer, { passive: true });
    addEventListener("resize", placer);
    return () => {
      document.querySelector(cible)?.classList.remove("d-vise");
      removeEventListener("scroll", placer);
      removeEventListener("resize", placer);
    };
  }, [n, etroit]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("dialog[open]") && finir();
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  });
  return (
    <section ref={boite} class="d-visite" role="dialog" aria-labelledby="d-vititre" data-testid="direction-visite">
      <div class="d-haut">
        <Gau tenue={tenue} k={1} buste />
        <div>
          <small>
            {n + 1} sur {etapes.length}
          </small>
          <h2 id="d-vititre" tabIndex={-1}>
            {titre}
          </h2>
        </div>
      </div>
      <p>{texte}</p>
      <div class="d-rang">
        <B sorte="r" petit onClick={() => (fin ? finir() : setN(n + 1))}>
          {fin ? "Terminer" : "Suivant"}
        </B>
        {n > 0 && (
          <B petit onClick={() => setN(n - 1)}>
            Retour
          </B>
        )}
        {!fin && (
          <B petit aria-label="Passer la visite" onClick={finir}>
            Passer
          </B>
        )}
      </div>
    </section>
  );
}
