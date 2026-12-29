import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { OBJETS, TENUE_DE_DEPART, changerObjet, vignetteDeLObjet, type Tenue } from "../../lib/gaulois";
import { flamme, lueurTramee } from "../../lib/jeu/scenes/pinceau";
import type { LesScenes, Pinceau } from "../../lib/jeu/scenes/types";
import { BANNIERES, vignetteDeLaBanniere } from "../../lib/village/bannieres";
import { FAMILIERS } from "../../lib/village/familiers";
import { cleDeLObjet } from "../../lib/village/fonds-objets";
import { arrete, chargerLesScenes, toileDe } from "../jeu/HallVivant";
import { CarteDeCosmetique } from "../village/CarteDeCosmetique";
import { carteDuFamilier } from "../village/cartes-des-choses";
import { ToileEnCases } from "./ToileEnCases";

/**
 * « Tes grands moments » : la flamme de série, un booster, un duel et un palier du pass, dessinés à la taille de l'écran (maquette
 * validée par le pilote le 29 décembre 2026 : les images du robot agrandies étaient floues). Ce sont des exemples, et l'écran le dit.
 */
const HARPE = "harpe-or";
const TENUE = { ...changerObjet(changerObjet(changerObjet(TENUE_DE_DEPART, "tete", "couronne-solstice"), "haut", "cape-aurore"), "arme", HARPE), cheveux: "longs", barbe: "moustache", bas: "braies-carreaux" } as Tenue;
const BANNIERE = BANNIERES.find((b) => b.id === "dragon-de-pierre")!;
const FAMILIER = FAMILIERS.find((f) => f.id === "cerf-aux-bois-d-or")!;
const TITRES = ["Ton pseudo ouvre un booster", "Ton pseudo bat un Gaulois", "Ton pseudo franchit un palier"];

function flammeDeSerie(jeux: LesScenes): (x: Pinceau, W: number, H: number, t: number) => void {
  const heros = toileDe(TENUE);
  return (x, W, H, t) => {
    x.fillStyle = "#0a1230";
    x.fillRect(0, 0, W, H);
    const decor = jeux.G2.fond("p1-camp");
    if (decor.complete && decor.naturalWidth) {
      const e = Math.max(1, Math.ceil(Math.max(W / 640, H / 360)));
      x.drawImage(decor, Math.round((W - 640 * e) / 2), -152, 640 * e, 360 * e);
    }
    x.fillStyle = "#0a1440b4";
    x.fillRect(0, 0, W, H);
    const [sol, X, fx] = [H - 5, W - 27, W - 59];
    lueurTramee(x, fx, sol - 14, 36 + 3 * Math.sin(t * 9), "#ff8a2c", 0.7);
    flamme(x, fx, sol + 1, 17, 34, t, 3);
    flamme(x, fx - 4, sol + 1, 9, 17, t + 3, 7);
    flamme(x, fx + 5, sol + 1, 8, 15, t + 6, 9);
    for (let i = 0; i < 16; i++) {
      const u = (t * 0.3 + i / 16) % 1;
      x.globalAlpha = 1 - u;
      x.fillStyle = i % 2 ? "#ffcb3a" : "#ff8a2c";
      x.fillRect(Math.round(fx + Math.sin(i * 7 + t) * 10), Math.round(sol - 20 - u * 46), 1, 1);
    }
    x.globalAlpha = 1;
    x.fillStyle = "#04081a90";
    x.fillRect(X - 15, sol - 1, 30, 3);
    x.drawImage(heros, X - 24, sol - 63);
  };
}

/** Un booster ouvert : une bannière couchée, un objet et un familier, dans les vraies cartes du jeu. */
function CartesDuBooster() {
  const boite = useRef<HTMLDivElement>(null);
  const [taille, setTaille] = useState({ w: 0, h: 0 });
  const scene = useMemo(() => vignetteDeLaBanniere(BANNIERE.id), []);
  useEffect(() => {
    const el = boite.current!;
    const o = new ResizeObserver(() => setTaille({ w: el.clientWidth, h: el.clientHeight }));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const petit = taille.w < 500;
  const l = Math.round(Math.min((taille.h * 0.86 * 70) / 98, taille.w * (petit ? 0.4 : 0.235)));
  const harpe = OBJETS.arme[HARPE]!;
  return (
    <div ref={boite} class="ac-mo-cartes">
      {l > 40 && (
        <>
          {!petit && <CarteDeCosmetique nom={BANNIERE.nom} rarete={BANNIERE.rarete} cle={`banniere/${BANNIERE.id}`} dessin={null} scene={scene} couchee type="Bannière" effets={null} largeur={Math.round(((l * 98) / 70) * (124 / 89) * 0.82)} />}
          <CarteDeCosmetique nom={harpe.nom} rarete={harpe.rarete} cle={cleDeLObjet("arme", HARPE)} dessin={vignetteDeLObjet("arme", HARPE)} largeur={l} />
          <CarteDeCosmetique {...carteDuFamilier(FAMILIER)} {...(petit ? { piedDroit: undefined } : {})} largeur={l} />
        </>
      )}
    </div>
  );
}

export default function LesMoments({ logo }: { logo: string }) {
  const [jeux, setJeux] = useState<LesScenes | null>(null);
  const [n, setN] = useState(0);
  const cadre = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Le code des scènes ne se charge qu'à l'approche de celle-ci.
    const approche = new IntersectionObserver(
      (e) => {
        if (!e.at(-1)!.isIntersecting) return;
        approche.disconnect();
        void chargerLesScenes().then((s) => setJeux(s.jeux)).catch(() => undefined);
      },
      { rootMargin: "300px" },
    );
    approche.observe(cadre.current!);
    // Le suivant n'arrive que si l'on regarde, et jamais en pause.
    const i = setInterval(() => {
      if (!arrete() && cadre.current?.offsetParent) setN((v) => (v + 1) % TITRES.length);
    }, 7000);
    return () => {
      approche.disconnect();
      clearInterval(i);
    };
  }, []);
  const dessinDeFlamme = useMemo(() => jeux && flammeDeSerie(jeux), [jeux]);
  return (
    <div class="ac-moments">
      <div class="ac-affiche ac-mo ac-mo-flamme" role="img" aria-label="Exemple : une série de 10 victoires d'affilée, la flamme grandit">
        {dessinDeFlamme && <ToileEnCases haut={76} repos={7} dessin={dessinDeFlamme} />}
        <div class="ac-mo-mots">
          <small>Exemple</small>
          <strong>10</strong>
          <b>victoires d'affilée</b>
          <span>La flamme de ton pseudo grandit</span>
        </div>
      </div>
      <div ref={cadre} class="ac-affiche ac-mo ac-mo-robot" role="img" aria-label="Exemples : un booster ouvert, un duel gagné, un palier du pass">
        <header>
          <img src={logo} alt="" width="96" height="96" />
          <b>{TITRES[n]}</b>
          <small>Exemple</small>
        </header>
        <div class="ac-mo-scene" key={n}>
          {n === 0 ? <CartesDuBooster /> : jeux && (n === 1 ? <ToileEnCases haut={130} repos={3.4} dessin={jeux["duel"]!} /> : <ToileEnCases haut={168} repos={7} dessin={jeux["pass"]!} />)}
        </div>
      </div>
    </div>
  );
}
