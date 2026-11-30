/* Les vraies cartes du plan « combinaison » (30 novembre 2026, demande du pilote : « dans la cinématique tu peux mettre les
   vraies cartes avec leurs effets holo appropriés à la carte »). Le holo des cartes est fait par la feuille (`24-cartes.css`,
   la lumière `--cc-x`, `--cc-y`, `--cc-o`) : une toile ne peut pas le peindre. Les cartes de ta pose (`CarteDuDuel`, le
   modèle unique, fétiche comprise) sont donc posées dans la couche, par-dessus la toile et à sa taille ; leur chute, leur
   éventail et le reflet qui passe sur chacune suivent l'instant du plan (`placeDeLaCarte` de `encre.ts`). L'encre, le nom
   de la combinaison et le « FOIS n » restent sur la toile. Décoratives : la couche est muette et inerte, le clic la
   traverse jusqu'au voile, qui ferme la cinématique. */
import { render } from "preact";
import { CarteDuDuel } from "../CartesDeLaMain";
import { W, H } from "./moteur";
import { LARGEUR_DE_LA_CARTE, placeDeLaCarte, type DonneesDuFilm } from "./encre";

export interface CartesDuFilm {
  /** Pose les cartes à l'instant `t` du plan, en millisecondes. */
  poser: (t: number) => void;
  /** Retire les cartes de la page (leurs composants démontés, leur lumière oubliée). */
  retirer: () => void;
}

/** Ajoute la couche des cartes à `voile`, cachées jusqu'à leur chute. Lève une erreur si une carte ne se rend pas. */
export function poserLesCartes(voile: HTMLElement, cartes: DonneesDuFilm["cartes"]): CartesDuFilm {
  const couche = document.createElement("div");
  couche.className = "mg-cine-cartes";
  couche.setAttribute("aria-hidden", "true");
  couche.setAttribute("inert", "");
  // La largeur d'une carte, en part de celle de la toile : l'anneau et la gerbe de la toile tombent sous son bord.
  couche.style.setProperty("--cine-l", ((LARGEUR_DE_LA_CARTE / W) * 100).toFixed(4));
  try {
    render(
      <>
        {cartes.map(({ id, fetiche }, i) => (
          <div key={i} class="mg-cine-carte">
            <CarteDuDuel id={id} fetiche={!!fetiche} />
          </div>
        ))}
      </>,
      couche,
    );
  } catch (e) {
    try { render(null, couche); } catch { /* rien à démonter */ }
    throw e;
  }
  voile.append(couche);
  const places = Array.from(couche.children) as HTMLElement[];
  let retiree = false;
  return {
    poser(t) {
      const n = places.length;
      places.forEach((el, i) => {
        const p = placeDeLaCarte(i, n, t);
        el.style.visibility = p.vue ? "visible" : "hidden";
        // La place en part de la couche (`cqw`, `cqh`) : la même image sur un téléphone et sur un grand écran.
        el.style.transform = `translate(calc(${((p.x / W) * 100).toFixed(3)}cqw - 50%), calc(${((p.y / H) * 100).toFixed(3)}cqh - 50%)) rotate(${p.rot.toFixed(4)}rad) scale(${p.echelle.toFixed(4)})`;
        el.style.setProperty("--cc-x", p.lumiere.x.toFixed(4));
        el.style.setProperty("--cc-y", p.lumiere.y.toFixed(4));
        el.style.setProperty("--cc-o", p.lumiere.o.toFixed(3));
      });
    },
    retirer() {
      if (retiree) return;
      retiree = true;
      try { render(null, couche); } catch { /* déjà vide */ }
      couche.remove();
    },
  };
}
