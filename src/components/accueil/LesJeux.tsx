import { useEffect, useRef, useState } from "preact/hooks";
import { cartesACollectionner, dessinDeLaCarte, type CarteDeLAccueil } from "../../lib/cartes-de-l-accueil";
import type { Tenue } from "../../lib/gaulois";
import type { LaSalleDuCasino } from "../../lib/jeu/scenes/types";
import { SceneVivante, arrete, chargerLesScenes, toileDe } from "../jeu/HallVivant";
import { CarteDeCosmetique } from "../village/CarteDeCosmetique";

/**
 * Les huit jeux de « Mon Gaulois » (maquette validée par le pilote le 29 décembre 2026) : la bande défile de gauche à droite avec
 * la molette, sans bouton. Chaque jeu est la vraie scène du hall (`HallVivant.tsx`), en grand ; la salle du casino se traverse
 * avec la bande ; les vraies cartes tournent autour d'un Gaulois du clan. Sans script : la bande se fait défiler à la main.
 */
const JEUX: readonly { id: string; titre: string; texte: string }[] = [
  { id: "duel", titre: "Le duel", texte: "En développement." },
  { id: "pochettes", titre: "Les boosters", texte: "Un paquet à ouvrir, une carte à retourner." },
  { id: "marche", titre: "Le marché", texte: "Vends et achète aux autres membres, sans plafond de prix." },
  { id: "sentier", titre: "Le pass", texte: "Trente paliers par saison, gratuits." },
  { id: "forge", titre: "La forge", texte: "Trois objets d'une rareté en donnent un de la suivante." },
  { id: "casino", titre: "Le casino", texte: "" },
  { id: "loterie", titre: "La loterie", texte: "Chaque mardi à 21 h 30, trois gagnants." },
  { id: "vitrine", titre: "La vitrine", texte: "Les plus belles collections du clan." },
];
const STATIONS = ["La roue. En statères seulement.", "La machine : tire le levier.", "Le vingt-et-un, face au druide.", "Le poker du barde, et la grande table en direct."];

/** Joue `image` tant que `el` se voit, vingt fois par seconde au plus ; en pause, une seule image. */
function jouerEnVue(el: HTMLElement, image: (t: number) => void, cadence = 48): () => void {
  let vu = false;
  let demande = 0;
  let dernier = 0;
  let t = 0;
  const boucle = (ms: number): void => {
    demande = 0;
    if (!vu) return;
    if (ms - dernier >= cadence) {
      if (!arrete()) t += Math.min(0.1, (ms - dernier) / 1000);
      dernier = ms;
      image(t);
    }
    demande = requestAnimationFrame(boucle);
  };
  const oeil = new IntersectionObserver((e) => {
    vu = e.at(-1)!.isIntersecting;
    if (vu && !demande) demande = requestAnimationFrame(boucle);
  });
  oeil.observe(el);
  return () => {
    vu = false;
    cancelAnimationFrame(demande);
    oeil.disconnect();
  };
}

/** La salle du casino, quatre fois plus large qu'un autre jeu : la vue y passe avec la bande. */
function Casino({ camera }: { camera: { current: number } }) {
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = toile.current;
    const x = c?.getContext("2d");
    if (!c || !x) return;
    let casino: LaSalleDuCasino | null = null;
    void chargerLesScenes().then((s) => (casino = s.casino)).catch(() => undefined);
    return jouerEnVue(c, (t) => {
      const [w, h] = [c.clientWidth, c.clientHeight];
      if (!casino || !w || !h) return;
      const e = Math.max(1, Math.round((h / 330) * 2) / 2);
      const [W, H] = [Math.ceil(w / e), Math.ceil(h / e)];
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
      x.imageSmoothingEnabled = false;
      casino.taille(W, H, Math.floor(w / 4 / e));
      casino.dessiner(x, camera.current / e, t);
    });
  }, [camera]);
  return <canvas ref={toile} class="ac-jeu-toile" aria-hidden="true" />;
}

const RONDE = ["divin", "legendaire", "mystique", "divin", "legendaire", "epique", "divin", "mystique", "legendaire"];
const LARGE = 190;
const HAUTE = 266;

/** La vitrine : les vraies cartes tournent autour d'un Gaulois du clan, une à une au premier plan. */
function Ronde({ gens }: { gens: readonly Tenue[] }) {
  const hote = useRef<HTMLSpanElement>(null);
  const heros = useRef<HTMLCanvasElement>(null);
  const [cartes, setCartes] = useState<CarteDeLAccueil[]>([]);
  useEffect(() => {
    const el = hote.current;
    if (!el) return;
    const o = new IntersectionObserver(
      (e) => {
        if (!e.at(-1)!.isIntersecting) return;
        o.disconnect();
        const toutes = cartesACollectionner();
        setCartes(
          RONDE.flatMap((r, k) => {
            const l = toutes.filter((c) => c.rarete === r);
            return l[(k * 7 + 3) % Math.max(1, l.length)] ?? [];
          }),
        );
      },
      { rootMargin: "0px 60%" },
    );
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    const el = hote.current;
    const c = heros.current;
    const x = c?.getContext("2d");
    if (!el || !c || !x || cartes.length === 0) return;
    const l = [...el.querySelectorAll<HTMLElement>(":scope > i")];
    const N = l.length;
    const P = 2.7;
    let vu = -1;
    return jouerEnVue(
      el,
      (t) => {
        const [w, h] = [el.clientWidth, el.clientHeight];
        const s = t % P;
        const u = Math.max(0, Math.min(1, (s - 1.75) / 0.95));
        const tour = Math.floor(t / P) + u * u * (3 - 2 * u);
        const z0 = Math.min(1, (h * 0.4) / HAUTE);
        l.forEach((e, i) => {
          const a = ((i - tour) / N) * 2 * Math.PI;
          const [prof, cote] = [(Math.cos(a) + 1) / 2, Math.sin(a)];
          const avant = Math.max(0, 1 - Math.abs(((((i - tour) % N) + N + N / 2) % N) - N / 2));
          const y = h * (0.43 + 0.3 * prof) + Math.sin(t * 1.7 + i * 1.3) * 5 * (1 - avant);
          e.style.transform = `translate(${w / 2 + cote * Math.min(w * 0.4, 560) - LARGE / 2}px,${y - HAUTE / 2}px) scale(${z0 * (0.42 + 0.42 * prof + 0.18 * avant)}) rotateY(${-cote * 34}deg)`;
          e.style.zIndex = String(Math.round(prof * 100));
          e.style.filter = `brightness(${0.5 + 0.5 * prof})`;
        });
        const n = gens.length > 0 ? Math.floor(t / (P * 3)) % gens.length : -1;
        if (n >= 0 && n !== vu) {
          vu = n;
          x.clearRect(0, 0, 48, 64);
          x.drawImage(toileDe(gens[n]!), 0, 0);
        }
      },
      16,
    );
  }, [cartes, gens]);
  return (
    <span ref={hote} class="ac-ronde" aria-hidden="true">
      {cartes.map((c) => (
        <i key={c.cle}>
          <CarteDeCosmetique {...dessinDeLaCarte(c)} sansBoite moyenne largeur={LARGE} />
        </i>
      ))}
      <canvas ref={heros} width={48} height={64} />
    </span>
  );
}

export default function LesJeux({ gens, village }: { gens: Tenue[]; village: string }) {
  const section = useRef<HTMLDivElement>(null);
  const piste = useRef<HTMLUListElement>(null);
  const camera = useRef(0);
  const [vif, setVif] = useState(false);
  const [vu, setVu] = useState(0);
  const [station, setStation] = useState(0);
  useEffect(() => {
    const s = section.current;
    const p = piste.current;
    if (!s || !p) return;
    let course = 0;
    const avancer = (): void => {
      const large = document.documentElement.clientWidth;
      const a = Math.max(0, Math.min(course, -s.getBoundingClientRect().top));
      p.style.transform = `translate3d(${-a}px,0,0)`;
      const l = [...p.children] as HTMLElement[];
      const milieu = a + large / 2;
      setVu(Math.max(0, l.findIndex((j) => milieu < j.offsetLeft + j.offsetWidth + 9)));
      const un = l[0]!.offsetWidth;
      const salle = l[JEUX.findIndex((j) => j.id === "casino")]!;
      camera.current = Math.max(0, Math.min(salle.offsetWidth - un, a - salle.offsetLeft + (large - un) / 2));
      salle.style.setProperty("--dep", `${camera.current}px`);
      setStation(Math.min(3, Math.round(camera.current / un)));
    };
    const mesurer = (): void => {
      course = Math.max(0, p.scrollWidth - document.documentElement.clientWidth);
      s.style.height = `calc(100svh + ${course}px)`;
      avancer();
    };
    // Au clavier, le jeu choisi vient à l'écran avec la bande.
    const auClavier = (e: FocusEvent): void => {
      const j = (e.target as HTMLElement).closest("li");
      if (!j || !(e.target as HTMLElement).matches(":focus-visible")) return;
      p.parentElement!.scrollLeft = 0;
      scrollTo(0, s.getBoundingClientRect().top + scrollY + Math.min(course, j.offsetLeft - 20));
    };
    setVif(true);
    const taille = new ResizeObserver(mesurer);
    taille.observe(p);
    addEventListener("scroll", avancer, { passive: true });
    addEventListener("resize", mesurer);
    p.addEventListener("focusin", auClavier);
    return () => {
      taille.disconnect();
      removeEventListener("scroll", avancer);
      removeEventListener("resize", mesurer);
      p.removeEventListener("focusin", auClavier);
    };
  }, []);
  return (
    <div ref={section} class="ac-jeux-course" data-vif={vif ? "" : undefined}>
      <div class="ac-jeux-fixe">
        <ul ref={piste} class="ac-jeux-piste">
          {JEUX.map((j) => (
            <li key={j.id} class="ac-jeu" data-jeu={j.id} data-hote>
              <a href={village}>
                {j.id === "casino" ? <Casino camera={camera} /> : j.id === "vitrine" ? <Ronde gens={gens} /> : <SceneVivante id={j.id} gens={gens} enContinu enGrand />}
                {j.id === "vitrine" && <SceneVivante id="vitrine" gens={[]} enContinu enGrand />}
                <span class="ac-jeu-mots">
                  <b class="ac-h2">{j.titre}</b>
                  <span>{j.id === "casino" ? STATIONS[station] : j.texte}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <div class="ac-jeux-points" aria-hidden="true">
          {JEUX.map((j, i) => (
            <i key={j.id} data-vu={i === vu ? "" : undefined} />
          ))}
        </div>
      </div>
    </div>
  );
}
