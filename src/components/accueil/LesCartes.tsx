import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { NOMS_DES_RARETES } from "../../lib/accueil-jeu";
import { cartesACollectionner, dessinDeLaCarte, melanger, type CarteDeLAccueil } from "../../lib/cartes-de-l-accueil";
import { fmtInt } from "../../lib/format";
import { CarteDeCosmetique, useLargeurDeGrandeCarte } from "../village/CarteDeCosmetique";

/**
 * Toutes les cartes à collectionner (maquette validée par le pilote le 29 décembre 2026) : trois rangées qui passent, ou celles
 * d'une rareté ; « Tirer une carte » en montre une en grand, comme à l'ouverture d'un booster. Rien n'est gagné ni enregistré.
 * Une carte n'est dessinée que lorsqu'elle approche de l'écran.
 */
const COULEURS: Readonly<Record<string, string>> = { divin: "#7ff0ff", legendaire: "#ffc23a", mystique: "#ff6a7c", epique: "#b57bff", "peu-commun": "#4fd08a", commun: "#c3cee8", saison: "#ffe27a" };
const nomDe = (r: string): string => (r === "saison" ? "Saison" : (NOMS_DES_RARETES[r as keyof typeof NOMS_DES_RARETES] ?? r));
const PAR_RANG = 14;

function Carte({ c, large, montrer, cachee = false }: { c: CarteDeLAccueil; large: number; montrer: (c: CarteDeLAccueil) => void; cachee?: boolean }) {
  const place = useRef<HTMLButtonElement>(null);
  const [proche, setProche] = useState(false);
  useEffect(() => {
    const el = place.current;
    if (!el) return;
    const o = new IntersectionObserver((e) => setProche(e.at(-1)!.isIntersecting), { rootMargin: "300px" });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <button ref={place} type="button" class="ac-carte" style={{ width: `${large}px`, height: `${(large * 98) / 70}px` }} onClick={() => montrer(c)} aria-label={`${c.nom}, ${nomDe(c.rarete)}`} tabIndex={cachee ? -1 : undefined} aria-hidden={cachee ? "true" : undefined}>
      {proche && <CarteDeCosmetique {...dessinDeLaCarte(c)} sansBoite largeur={large} />}
    </button>
  );
}

/** Ce n'est pas un vrai booster : ni gain, ni les chances du jeu. */
export const MOT_DU_TIRAGE = "Tirage d'exemple : rien n'est gagné, et chaque carte a la même chance.";

function Tirage({ c, encore, fermer }: { c: CarteDeLAccueil; encore: () => void; fermer: () => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  const large = useLargeurDeGrandeCarte();
  useEffect(() => {
    boite.current?.showModal();
  }, []);
  return (
    <dialog ref={boite} class="ac-tirage" onClose={fermer} aria-label="La carte tirée">
      <div key={c.cle} class="ac-tiree">
        <CarteDeCosmetique {...dessinDeLaCarte(c)} grande sansBoite largeur={large} />
      </div>
      <p class="ac-exemple">{MOT_DU_TIRAGE}</p>
      <p>
        <button type="button" class="ac-b" onClick={encore}>
          Encore une
        </button>
        <button type="button" class="ac-b ac-b-contour" onClick={() => boite.current?.close()}>
          Fermer
        </button>
      </p>
    </dialog>
  );
}

export default function LesCartes() {
  const toutes = useMemo(cartesACollectionner, []);
  const raretes = useMemo(() => Object.keys(COULEURS).filter((r) => toutes.some((c) => c.rarete === r)), [toutes]);
  const rangs = useMemo(() => {
    const m = melanger(toutes);
    return [0, 1, 2].map((k) => m.slice(k * PAR_RANG, (k + 1) * PAR_RANG));
  }, [toutes]);
  const [rarete, setRarete] = useState<string | null>(null);
  const [plein, setPlein] = useState(false);
  const [tiree, setTiree] = useState<CarteDeLAccueil | null>(null);
  const [large, setLarge] = useState(210);
  useEffect(() => {
    const m = matchMedia("(max-width: 47.5rem)");
    const suivre = (): void => setLarge(m.matches ? 154 : 210);
    suivre();
    m.addEventListener("change", suivre);
    return () => m.removeEventListener("change", suivre);
  }, []);
  const choix = rarete ? toutes.filter((c) => c.rarete === rarete) : [];
  const montrees = plein ? choix : choix.slice(0, 24);
  const tirer = (): void => setTiree(toutes[Math.floor(Math.random() * toutes.length)] ?? null);
  const choisir = (r: string | null): void => {
    setRarete(r);
    setPlein(false);
  };
  return (
    <>
      <div class="ac-cartes-tete">
        <h2 id="cartes-titre" class="ac-h2">
          {fmtInt(toutes.length)} cartes à collectionner
        </h2>
        <button type="button" class="ac-b ac-b-contour" onClick={tirer}>
          Tirer une carte
        </button>
      </div>
      <div class="ac-filtres" role="group" aria-label="Rareté">
        <button type="button" aria-pressed={rarete === null} onClick={() => choisir(null)}>
          Toutes <em class="tnum">{toutes.length}</em>
        </button>
        {raretes.map((r) => (
          <button key={r} type="button" style={{ "--r": COULEURS[r] }} aria-pressed={rarete === r} onClick={() => choisir(r)}>
            {nomDe(r)} <em class="tnum">{toutes.filter((c) => c.rarete === r).length}</em>
          </button>
        ))}
      </div>
      {rarete === null ? (
        <div class="ac-mur">
          {rangs.map((l, k) => (
            <div key={k} class="ac-rang">
              {l.map((c) => (
                <Carte key={c.cle} c={c} large={large} montrer={setTiree} />
              ))}
              {l.map((c) => (
                <Carte key={`${c.cle}-2`} c={c} large={large} montrer={setTiree} cachee />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div class="ac-triees" style={{ "--large": `${large}px` }}>
          {montrees.map((c) => (
            <Carte key={c.cle} c={c} large={large} montrer={setTiree} />
          ))}
          {montrees.length < choix.length && (
            <p>
              <button type="button" class="ac-b ac-b-contour" onClick={() => setPlein(true)}>
                Voir les {choix.length}
              </button>
            </p>
          )}
        </div>
      )}
      {tiree && <Tirage c={tiree} encore={tirer} fermer={() => setTiree(null)} />}
    </>
  );
}
