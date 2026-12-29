import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { NOMS_DES_RARETES } from "../../lib/accueil-jeu";
import { PAR_RANG, cartesACollectionner, dessinDeLaCarte, melanger, rangsDuDefile, type CarteDeLAccueil } from "../../lib/cartes-de-l-accueil";
import { fmtInt } from "../../lib/format";
import type { Tenue } from "../../lib/gaulois";
import { feuilleDuFamilier, feuilleDuPorteur, saitPorter } from "../../lib/jeu/porteurs";
import { FAMILIERS } from "../../lib/village/familiers";
import { chargerLesScenes } from "../jeu/HallVivant";
import { CarteDeCosmetique, useLargeurDeGrandeCarte } from "../village/CarteDeCosmetique";

/**
 * Toutes les cartes à collectionner (maquette validée par le pilote le 29 décembre 2026) : les Gaulois des membres les
 * portent en défilé, sur le rempart puis sur la route, et de temps en temps un familier. Une rareté choisie, le défilé porte toutes ses
 * cartes ; il se tire à la souris ou au doigt. « Tirer une carte » en montre une en grand, comme à l'ouverture d'un booster. Rien n'est
 * gagné ni enregistré.
 * Une carte n'est dessinée que lorsqu'elle approche de l'écran.
 */
const COULEURS: Readonly<Record<string, string>> = { divin: "#7ff0ff", legendaire: "#ffc23a", mystique: "#ff6a7c", epique: "#b57bff", "peu-commun": "#4fd08a", commun: "#c3cee8", saison: "#ffe27a" };
const nomDe = (r: string): string => (r === "saison" ? "Saison" : (NOMS_DES_RARETES[r as keyof typeof NOMS_DES_RARETES] ?? r));
/** Les porteurs du défilé, les mêmes pour une carte et sa copie ; un sur cinq est un familier. */
const PORTEURS = 2 * PAR_RANG;
const estFamilier = (i: number): boolean => i % 5 === 3;
/** Le temps que met le défilé à avancer d'une carte, en secondes. */
const PAR_CARTE = 9;
/** Tirer de plus de tant de pixels n'est plus un clic. */
const TIRE = 6;

const auHasard = <T,>(l: readonly T[]): T[] => l.map((v) => ({ v, r: Math.random() })).sort((a, b) => a.r - b.r).map(({ v }) => v);

/** Une carte et celui qui la porte, dessinés seulement près de l'écran : le défilé peut en compter deux cents. */
function Portee({ i, feuille, c, large, montrer, cachee }: { i: number; feuille: string | undefined; c: CarteDeLAccueil; large: number; montrer: (c: CarteDeLAccueil) => void; cachee: boolean }) {
  const place = useRef<HTMLDivElement>(null);
  const [proche, setProche] = useState(false);
  useEffect(() => {
    const el = place.current;
    if (!el) return;
    const o = new IntersectionObserver((e) => setProche(e.at(-1)!.isIntersecting), { rootMargin: "300px" });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <div ref={place} class="ac-portee" style={{ "--pas": `${-((i * 0.37) % 1.2).toFixed(2)}s` }}>
      <button type="button" class="ac-carte" style={{ width: `${large}px`, height: `${(large * 98) / 70}px` }} onClick={() => montrer(c)} aria-label={`${c.nom}, ${nomDe(c.rarete)}`} tabIndex={cachee ? -1 : undefined} aria-hidden={cachee ? "true" : undefined}>
        {proche && <CarteDeCosmetique {...dessinDeLaCarte(c)} sansBoite largeur={large} />}
      </button>
      <span class="ac-porteur" data-marche={proche ? "" : undefined} style={{ backgroundImage: proche && feuille ? `url(${feuille})` : undefined }} aria-hidden="true" />
    </div>
  );
}

/** Un rang du défilé, en deux moitiés pareilles pour tourner sans fin. Le tirer avance ou recule son animation. */
function Rang({ rang, k, feuilles, large, montrer }: { rang: { c: CarteDeLAccueil; copie: boolean }[]; k: number; feuilles: readonly string[]; large: number; montrer: (c: CarteDeLAccueil) => void }) {
  const file = useRef<HTMLDivElement>(null);
  const prise = useRef<{ x: number; t: number; tire: boolean } | null>(null);
  const duree = rang.length * PAR_CARTE;
  const animation = (): Animation | undefined => file.current?.getAnimations()[0];
  const tirer = (e: PointerEvent): void => {
    const p = prise.current;
    const a = animation();
    // Le bouton relâché hors du rang : la prise est finie.
    if (e.buttons === 0) prise.current = null;
    if (!prise.current || !p || !a || !file.current) return;
    const ecart = e.clientX - p.x;
    if (!p.tire && Math.abs(ecart) < TIRE) return;
    if (!p.tire) file.current.setPointerCapture(e.pointerId);
    p.tire = true;
    const tour = duree * 1000;
    const t = p.t + ((k % 2 ? 1 : -1) * ecart * tour) / (file.current.scrollWidth / 2);
    a.currentTime = ((t % tour) + tour) % tour;
  };
  // Au clavier, la carte choisie vient au milieu de l'écran : le défilé s'arrête dessus.
  const amener = (e: FocusEvent): void => {
    const carte = e.target as HTMLElement;
    const a = animation();
    if (!a || !file.current || !carte.matches(":focus-visible")) return;
    const moitie = file.current.scrollWidth / 2;
    const place = carte.getBoundingClientRect().left - file.current.getBoundingClientRect().left;
    const passe = Math.min(1, Math.max(0, (place - (document.documentElement.clientWidth - large) / 2) / moitie));
    a.currentTime = Math.min(0.9999, k % 2 ? 1 - passe : passe) * duree * 1000;
  };
  return (
    <div
      ref={file}
      onFocusIn={amener}
      class="ac-rang"
      data-sol="bas"
      style={{ animationDuration: `${duree}s` }}
      onPointerDown={(e) => {
        if (e.button === 0) prise.current = { x: e.clientX, t: Number(animation()?.currentTime ?? 0), tire: false };
      }}
      onPointerMove={tirer}
      onPointerUp={() => {
        // La carte par où on a tiré rend le focus : sinon le défilé resterait arrêté.
        if (prise.current?.tire && document.activeElement instanceof HTMLElement) document.activeElement.blur();
        setTimeout(() => (prise.current = null));
      }}
      onPointerCancel={() => (prise.current = null)}
      onDragStart={(e) => e.preventDefault()}
      onClickCapture={(e) => {
        if (prise.current?.tire) e.stopPropagation();
      }}
    >
      {[false, true].map((double) =>
        rang.map(({ c, copie }, i) => <Portee key={`${i}-${double}`} i={i} feuille={feuilles[(i + k * PAR_RANG) % PORTEURS]} c={c} large={large} montrer={montrer} cachee={copie || double} />),
      )}
    </div>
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

/** `gens` : les tenues des membres au pseudo public, relevées à la construction. Sans relevé, des Gaulois du village les remplacent. */
export default function LesCartes({ gens }: { gens: Tenue[] }) {
  const toutes = useMemo(cartesACollectionner, []);
  const raretes = useMemo(() => Object.keys(COULEURS).filter((r) => toutes.some((c) => c.rarete === r)), [toutes]);
  const [rarete, setRarete] = useState<string | null>(null);
  const rangs = useMemo(() => {
    const m = melanger(toutes);
    return rangsDuDefile(rarete ? m.filter((c) => c.rarete === rarete) : m.slice(0, 2 * PAR_RANG));
  }, [toutes, rarete]);
  const [tiree, setTiree] = useState<CarteDeLAccueil | null>(null);
  const [large, setLarge] = useState(196);
  useEffect(() => {
    const m = matchMedia("(max-width: 47.5rem)");
    const suivre = (): void => setLarge(m.matches ? 140 : 196);
    suivre();
    m.addEventListener("change", suivre);
    return () => m.removeEventListener("change", suivre);
  }, []);
  const [feuilles, setFeuilles] = useState<string[]>([]);
  useEffect(() => {
    // Un porteur à la fois : la page reste fluide pendant qu'ils s'habillent.
    let vivant = true;
    const membres = auHasard(gens);
    const betes = auHasard(FAMILIERS.filter(saitPorter));
    const habiller = (i: number, tenue: (n: number) => Tenue): void => {
      if (!vivant || i >= PORTEURS) return;
      const feuille = estFamilier(i) ? feuilleDuFamilier(betes[i % betes.length]!) : feuilleDuPorteur(membres.length > 0 ? membres[(i - Math.floor((i + 1) / 5)) % membres.length]! : tenue(900 + i));
      const url = feuille.toDataURL();
      setFeuilles((l) => [...l, url]);
      setTimeout(habiller, 30, i + 1, tenue);
    };
    void chargerLesScenes().then(({ jeux }) => habiller(0, jeux.G2.habit)).catch((e: unknown) => console.warn("Accueil :", e));
    return () => {
      vivant = false;
    };
  }, []);
  const tirer = (): void => setTiree(toutes[Math.floor(Math.random() * toutes.length)] ?? null);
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
        <button type="button" aria-pressed={rarete === null} onClick={() => setRarete(null)}>
          Toutes <em class="tnum">{toutes.length}</em>
        </button>
        {raretes.map((r) => (
          <button key={r} type="button" style={{ "--r": COULEURS[r] }} aria-pressed={rarete === r} onClick={() => setRarete(r)}>
            {nomDe(r)} <em class="tnum">{toutes.filter((c) => c.rarete === r).length}</em>
          </button>
        ))}
      </div>
      <div class="ac-mur">
        {rangs.map((rang, k) => (
          <Rang key={`${rarete}-${k}`} rang={rang} k={k} feuilles={feuilles} large={large} montrer={setTiree} />
        ))}
      </div>
      {tiree && <Tirage c={tiree} encore={tirer} fermer={() => setTiree(null)} />}
    </>
  );
}
