import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { OBJETS, RARETES_DES_OBJETS, TENUE_DE_DEPART, type Tenue } from "../../lib/gaulois";
import { sceauDuPalier } from "../../lib/jeu/pass-forge";
import { ETAPES, etapesAtteintes, placeDuNouveau, seuilDeLEtape, type PremiersPas } from "../../lib/village/premiers-pas";
import { arrete, toileDe } from "../jeu/HallVivant";
import { Etiquette, Px } from "../jeu/Pixels";
import { echelleDeScene, useToileDeScene } from "../jeu/toile-de-scene";
import { BoutonDuJeu } from "./BoutiqueDuJeu";
import { ImageEnCases } from "./ImageEnCases";
import { BoosterDuPalier, Vignette } from "./Sentier";
import { colonne, peindreLePays, portail, tempsQuIlFait, torche } from "./paysages-de-la-route";

/**
 * Les premiers pas dessinés comme la route du pass et la semaine du guerrier (29 décembre 2026) : la même scène, à la même
 * taille. Cinq bornes jusqu'à la porte ; à chaque étape atteinte une torche s'allume, et le Gaulois avance. Rien n'est décidé
 * ici : le serveur dit où il en est.
 */
const HAUT = 176;
const DEPART = 20;
const PAS_AU_MOINS = 60;
/** Il se tient à côté de sa borne : la plaque et le bouton de l'étape restent lisibles. */
const A_COTE = 27;

export function RouteDesPremiersPas({ route, tenue, occupe, onOuvrir }: { route: PremiersPas; tenue: Tenue | null; occupe: boolean; onOuvrir: (etape: number) => void }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const defile = useRef<HTMLDivElement>(null);
  const [vue, setVue] = useState({ e: 3, large: 480 });
  useEffect(() => {
    const d = defile.current;
    if (!d) return;
    const mesurer = (): void => {
      const e = echelleDeScene(d.clientHeight, HAUT);
      setVue({ e, large: Math.floor(d.clientWidth / e) });
    };
    mesurer();
    const taille = new ResizeObserver(mesurer);
    taille.observe(d);
    return () => taille.disconnect();
  }, []);
  const { e } = vue;
  const pas = Math.max(PAS_AU_MOINS, Math.floor((vue.large - DEPART) / (ETAPES.length + 0.5)));
  const place = placeDuNouveau(route);
  const faites = etapesAtteintes(route);
  const moi = DEPART + place * pas + (place === 0 ? 0 : place === ETAPES.length ? -A_COTE : A_COTE);
  const regard = route.etapes.find((x) => x.atteinte && !x.ouverte)?.etape ?? place;
  const gaulois = useMemo(() => toileDe(tenue ?? TENUE_DE_DEPART), [tenue]);

  useEffect(() => {
    // Sur téléphone, la route défile de côté : elle s'ouvre sur le premier booster prêt, sinon sur le Gaulois.
    const d = defile.current;
    if (d) d.scrollTo({ left: (DEPART + regard * pas) * e - d.clientWidth / 2 });
  }, [regard, pas, e]);

  const venu = useRef<number | null>(null);
  useToileDeScene(toile, HAUT, (o, x, W, H, t, ech) => {
    venu.current ??= t;
    const cam = (defile.current?.scrollLeft ?? 0) / ech;
    // Le pays avance avec lui : la plaine au départ, d'autres pays à mesure des étapes.
    const long = 30 * 78;
    const la = (((place / ETAPES.length) * 4 + 0.5) / 5) * long + 40 - W / 2;
    const pays = { cam: la, moi: la + moi - cam, depart: 40, pas: 78, paliers: 30, fin: long };
    const sol = peindreLePays(o, x, W, H, t, pays);
    const u = arrete() ? 1 : Math.min(1, (t - venu.current) / 2);
    const lui = moi - 60 * (1 - u);
    ETAPES.forEach(({ etape, rarete }, i) => {
      const X = Math.round(DEPART + etape * pas - cam);
      if (X < -170 || X > W + 170) return;
      const mien = route.etapes[i]!;
      const couleur = o.COUL[rarete] ?? "#ffffff";
      if (etape === ETAPES.length) portail(o, x, X, sol, t);
      if (mien.atteinte && !mien.ouverte) {
        o.rayons(x, X, sol - 82, 60, t * 1.2, couleur, 0.5, 14);
        colonne(o, x, X, sol, t, couleur);
      } else if (!mien.atteinte) colonne(o, x, X, sol, t, couleur, 0.3);
      torche(o, x, X - 17, sol + 3, t, mien.atteinte ? Math.max(0, Math.min(1, etape > place ? 1 : (lui - (DEPART + etape * pas) + 24) / 20)) : 0);
      o.borne(x, X, sol + 1, etape, mien.atteinte, 9);
    });
    const X = lui - cam;
    const saut = u >= 1 && t % 5 < 0.45 ? Math.sin(((t % 5) / 0.45) * Math.PI) * 9 : 0;
    o.ombre(x, X, sol + 6, 15, 0.4);
    if (u < 1) o.marcher(x, gaulois, X, sol + 6, t * 3.2, {});
    else o.spr(x, gaulois, X, sol + 6 - saut - (Math.sin(t * 2.2) > 0.3 ? 1 : 0));
    tempsQuIlFait(o, x, W, H, sol, t, pays);
  });

  return (
    <>
      <div class="rp-haut chemin-haut">
        <div class="rp-titre">
          <Px t="Les premiers pas" couleur="creme" relief="cerne" classe="rp-nom" muet />
          <h3 id="premiers-pas-titre" class="sr-only">
            Les premiers pas
          </h3>
        </div>
        <div class="rp-avance">
          <Etiquette t={`${faites} sur ${ETAPES.length}`} ton="or" dit={`${faites} ${faites > 1 ? "étapes" : "étape"} sur ${ETAPES.length}`} />
        </div>
      </div>
      <section class="rp-scene chemin-scene" style={`--e:${e};--pas:${pas};--depart:${DEPART}`} aria-labelledby="premiers-pas-titre" data-testid="premiers-pas">
        <canvas ref={toile} class="rp-toile" aria-hidden="true" />
        <div ref={defile} class="rp-defile" tabIndex={0} role="group" aria-label="Les étapes">
          <ol class="rp-paliers">
            {ETAPES.map(({ etape, rarete, nom }, i) => {
              const mien = route.etapes[i]!;
              const etat = mien.ouverte ? "pris" : mien.atteinte ? "a-prendre" : "ferme";
              const objet = mien.pris ? (OBJETS[mien.pris.emplacement][mien.pris.objet] ?? null) : null;
              return (
                <li key={etape} class="rp-etape" data-etat={etat} data-rarete={rarete} style={`--i:${etape}`} title={objet?.nom} data-testid={`premier-pas-${etape}`}>
                  <span class="sr-only">
                    Étape {etape}, booster {RARETES_DES_OBJETS[rarete].nom.toLowerCase()}
                  </span>
                  <span class="rp-objet">
                    {mien.pris ? <Vignette refObjet={mien.pris} place={84} /> : <BoosterDuPalier rarete={rarete} classe="rp-booster" />}
                    {etat === "pris" && (
                      <>
                        <ImageEnCases cle="pass-sceau" dessin={sceauDuPalier} echelle={2} classe="rp-sceau" />
                        <span class="sr-only">{objet ? `${objet.nom}, reçu` : "ouvert"}</span>
                      </>
                    )}
                  </span>
                  {etat === "a-prendre" && <BoutonDuJeu t="Ouvrir" dit={`Ouvrir le booster : ${nom}`} disabled={occupe} onClick={() => onOuvrir(etape)} testid={`premier-pas-ouvrir-${etape}`} classe="pj-prendre" />}
                  <span class="rp-plaque">
                    <Px t={nom} couleur={rarete} relief="cerne" plie dit={nom} />
                    {etat === "ferme" && <small>{seuilDeLEtape(etape, route.parties)}</small>}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>
    </>
  );
}
