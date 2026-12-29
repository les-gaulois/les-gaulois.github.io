import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { GauloisDeLaCommande } from "../../lib/accueil-scenes";
import type { Tenue } from "../../lib/gaulois";
import { BANNIERES, vignetteDeLaBanniere } from "../../lib/village/bannieres";
import { CADRES } from "../../lib/village/cadres";
import { CARTES } from "../../lib/village/cartes";
import { sansCadre } from "../../lib/village/decor-banniere";
import { familierDe } from "../../lib/village/familiers";
import { FLAMME } from "../../lib/flamme-serie";
import { arrete } from "../jeu/HallVivant";
import { NiveauEmblem } from "../NiveauEmblem";
import { peindre } from "../village/BoutiquePixels";
import { CarteAnimee } from "../village/CarteAnimee";

/**
 * `/macarte` et `/gaulois`, sur l'accueil (maquette validée par le pilote le 29 décembre 2026) : les vraies cartes du jeu, portées par
 * de vrais Gaulois du clan ; décor, effet et cadre changent un par un pour montrer le choix.
 */
const beaux = <T extends { id: string; rarete: string }>(l: readonly T[]): T[] => l.filter((o) => ["legendaire", "mystique", "epique"].includes(o.rarete));
const FONDS = new Map<string, string>();
function fondDe(id: string): string {
  const connu = FONDS.get(id);
  if (connu !== undefined) return connu;
  const vignette = vignetteDeLaBanniere(id);
  const v = vignette ? sansCadre(vignette) : null;
  let url = "";
  if (v) {
    const c = document.createElement("canvas");
    c.width = v.largeur;
    c.height = v.hauteur;
    const x = c.getContext("2d")!;
    v.cases.forEach((couleur, i) => {
      if (!couleur) return;
      x.fillStyle = couleur;
      x.fillRect(i % v.largeur, Math.floor(i / v.largeur), 1, 1);
    });
    url = c.toDataURL();
  }
  FONDS.set(id, url);
  return url;
}

export default function MesCartes({ gaulois, commande }: { gaulois: { nom: string; tenue: Tenue; familier: string | null }[]; commande: GauloisDeLaCommande | null }) {
  const racine = useRef<HTMLDivElement>(null);
  const flamme = useRef<HTMLCanvasElement>(null);
  useEffect(() => peindre(flamme.current, FLAMME.largeur, FLAMME.hauteur, FLAMME.cases), []);
  const [tour, setTour] = useState(0);
  const [vu, setVu] = useState(false);
  const listes = useMemo(() => ({ decors: beaux(BANNIERES), effets: beaux(CARTES), cadres: beaux(CADRES) }), []);
  useEffect(() => {
    const el = racine.current;
    if (!el) return;
    const o = new IntersectionObserver((e) => setVu(e.at(-1)!.isIntersecting));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!vu) return;
    const m = setInterval(() => !arrete() && setTour((n) => n + 1), 1500);
    return () => clearInterval(m);
  }, [vu]);
  // À chaque tour, une seule carte change, et une seule chose sur elle.
  const carte = (i: number, sorte: number): number => Math.floor(Math.max(0, tour - i - sorte * 4 + 11) / 12) * 17 + i * 5;
  const choix = <T,>(l: readonly T[], n: number): T | null => l[n % Math.max(1, l.length)] ?? null;
  const une = (g: { nom: string; tenue: Tenue; familier: string | null }, i: number, cadre: boolean) => {
    const decor = choix(listes.decors, carte(i, 0));
    return <CarteAnimee finition={choix(listes.effets, carte(i, 1))} cadre={cadre ? (choix(listes.cadres, carte(i, 2))?.id ?? null) : null} tenue={g.tenue} fond={vu && decor ? `--banniere:url(${fondDe(decor.id)})` : undefined} familier={g.familier ? familierDe(g.familier) : null} nom={g.nom} classe="podium-cartes seule" />;
  };
  return (
    <div ref={racine} class="ac-mescartes">
      <div class="ac-commande">
        <div class="ac-alignees ac-trois">
          {gaulois.slice(0, 3).map((g, i) => (
            <div key={g.nom}>{une(g, i, true)}</div>
          ))}
        </div>
        <b>/macarte</b>
      </div>
      {commande && (
        <div class="ac-commande">
          <div class="ac-alignees ac-large">
            <div>{une(commande, 3, false)}</div>
            {commande.compte && (
              <span class="ac-insigne" data-cote="niveau" aria-hidden="true">
                <NiveauEmblem account={commande.compte} size="lg" />
              </span>
            )}
            {commande.serie > 1 && (
              <span class="ac-insigne" data-cote="flamme" aria-hidden="true">
                <canvas ref={flamme} width={FLAMME.largeur} height={FLAMME.hauteur} />
                <b>{commande.serie}</b>
              </span>
            )}
          </div>
          <b>/gaulois</b>
        </div>
      )}
    </div>
  );
}
