import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Tenue } from "../../lib/gaulois";
import { paquet } from "../../lib/jeu/boosters";
import { sceauDuPalier } from "../../lib/jeu/pass-forge";
import { modeleParId, type DessinDuModele } from "../../lib/village/modeles";
import { CASES_A_BOOSTER, CREATURES, JOKERS, JOURS, JOURS_DE_LA_SAISON, boosterDeLaCase, motDeLaSemaine, type BoosterDeLaSemaine, type Semaine } from "../../lib/village/semaine";
import { arrete, toileDe } from "../jeu/HallVivant";
import { Etiquette, Icone, Px } from "../jeu/Pixels";
import { echelleDeScene, useToileDeScene } from "../jeu/toile-de-scene";
import { BoutonDuJeu } from "./BoutiqueDuJeu";
import { ImageEnCases } from "./ImageEnCases";
import { colonne, peindreLePays, portail, tempsQuIlFait, torche } from "./paysages-de-la-route";

/**
 * La semaine du guerrier dessinée comme la route du pass (29 décembre 2026, demande du pilote : « en thème avec le reste »).
 * Sept bornes ; à chaque jour gagné une torche s'allume et le pays change, de l'aube à l'aurore ; au bout, les cinq créatures
 * attendent devant la porte et sortent de l'ombre à mesure que la semaine avance. Rien n'est décidé ici.
 */
const HAUT = 176;
const DEPART = 20;
/** Les cases de la place des créatures, au bout de la route. */
const PLACE = 212;
/** D'une créature à l'autre : la place de son nom, ou de son bouton. */
const ECART = 40;
const PAS_AU_MOINS = 40;
const JOURS_DE_MARCHE = Array.from({ length: JOURS - 1 }, (_, i) => i + 1);
/** Les marches du socle : celle du milieu est la plus haute. */
const MARCHES = [2, 8, 14, 8, 2];

const enToile = (d: DessinDuModele): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = d.largeur;
  c.height = d.hauteur;
  const x = c.getContext("2d")!;
  d.cases.forEach((k, i) => {
    if (!k) return;
    x.fillStyle = k;
    x.fillRect(i % d.largeur, Math.floor(i / d.largeur), 1, 1);
  });
  return c;
};

export function RouteDeLaSemaine({
  s,
  tenue,
  devoiler,
  occupe,
  avant,
  onOuvrir,
  onChoisir,
}: {
  s: Semaine;
  tenue: Tenue;
  devoiler: (tenue: Tenue, id: string, part: number) => DessinDuModele;
  occupe: boolean;
  /** Un booster gagné dans une série d'avant. */
  avant: BoosterDeLaSemaine | undefined;
  onOuvrir: (b: BoosterDeLaSemaine) => void;
  onChoisir: (id: string) => void;
}) {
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
  const pas = Math.max(PAS_AU_MOINS, Math.floor((vue.large - DEPART - PLACE) / (JOURS - 0.5)));
  const debutDeLaPlace = DEPART + pas * (JOURS - 0.5);
  const milieu = debutDeLaPlace + PLACE / 2;
  const fini = s.fait >= JOURS;
  const moi = fini ? DEPART + (JOURS - 1) * pas : DEPART + s.fait * pas;
  const part = s.a_choisir ? 1 : Math.max(s.fait / JOURS, s.total / JOURS_DE_LA_SAISON);
  const sept = s.sept === "booster" ? boosterDeLaCase(s, JOURS) : null;

  const gaulois = useMemo(() => toileDe(tenue), [tenue]);
  const montrees: readonly string[] = s.creature ? [s.creature] : CREATURES;
  const betes = useMemo(() => montrees.map((id) => enToile(devoiler(tenue, id, s.creature ? 1 : part))), [tenue, part, s.creature, devoiler]);
  const placeDe = (i: number): number => milieu + (montrees.length === 1 ? 0 : (i - 2) * ECART);

  useEffect(() => {
    // Sur téléphone, la route défile de côté : elle s'ouvre sur le Gaulois, ou sur les créatures à choisir.
    const d = defile.current;
    if (d) d.scrollTo({ left: (s.a_choisir ? milieu : moi) * e - d.clientWidth / 2 });
  }, [moi, milieu, e, s.a_choisir]);

  const venu = useRef<number | null>(null);
  useToileDeScene(toile, HAUT, (o, x, W, H, t, ech) => {
    venu.current ??= t;
    const cam = (defile.current?.scrollLeft ?? 0) / ech;
    // Le pays du jour : la plaine au départ, la nuit d'aurore au bout de la semaine.
    const long = 30 * 78;
    const jour = Math.min(s.fait, JOURS) / JOURS;
    const la = ((jour * 4 + 0.5) / 5) * long + 40 - W / 2;
    const pays = { cam: la, moi: la + moi - cam, depart: 40, pas: 78, paliers: 30, fin: long };
    const sol = peindreLePays(o, x, W, H, t, pays);
    const u = arrete() ? 1 : Math.min(1, (t - venu.current) / 2);
    const lui = moi - 60 * (1 - u);
    // La porte et les cinq créatures sur leurs marches.
    const M = Math.round(milieu - cam);
    if (M > -160 && M < W + 160) {
      portail(o, x, M, sol - 6, t);
      if (s.a_choisir) o.rayons(x, M, sol - 40, 170, t * 0.8, "#ffd23f", 0.4, 18);
      const place = montrees.length === 1 ? [14] : MARCHES;
      place.forEach((h, i) => {
        const X = Math.round(placeDe(i) - cam);
        x.fillStyle = "#1a2150";
        x.fillRect(X - 18, sol + 8 - h, 36, h + 12);
        x.fillStyle = "#4a579a";
        x.fillRect(X - 17, sol + 8 - h, 34, h + 10);
        x.fillStyle = "#8c9cde";
        x.fillRect(X - 17, sol + 8 - h, 34, 3);
        const bete = betes[i];
        if (!bete) return;
        if (s.a_choisir || s.creature) colonne(o, x, X, sol + 4 - h, t + i, "#ffd23f", 0.6);
        o.ombre(x, X, sol + 9 - h, 13, 0.5);
        o.spr(x, bete, X, sol + 9 - h - (Math.sin(t * 2 + i * 1.3) > 0.4 ? 1 : 0));
      });
    }
    // Les bornes des six premiers jours ; un booster à ouvrir tient dans sa colonne de lumière.
    for (const n of JOURS_DE_MARCHE) {
      const X = Math.round(DEPART + n * pas - cam);
      if (X < -60 || X > W + 60) continue;
      const booster = CASES_A_BOOSTER.includes(n);
      if (booster && boosterDeLaCase(s, n)) colonne(o, x, X, sol, t, "#ffd23f");
      else if (n === s.fait + 1) colonne(o, x, X, sol, t, "#ffffff", 0.35 + 0.15 * Math.sin(t * 2));
      else if (booster && n > s.fait) colonne(o, x, X, sol, t, "#c78bff", 0.3);
      torche(o, x, X - 15, sol + 3, t, n <= s.fait ? Math.max(0, Math.min(1, (lui - (DEPART + n * pas) + 24) / 20)) : 0);
      o.borne(x, X, sol + 1, n, n <= s.fait, 9);
    }
    // Le Gaulois : il arrive en marchant jusqu'à son dernier jour gagné.
    const X = lui - cam;
    const saut = u >= 1 && t % 5 < 0.45 ? Math.sin(((t % 5) / 0.45) * Math.PI) * 9 : 0;
    o.ombre(x, X, sol + 6, 15, 0.4);
    if (u < 1) o.marcher(x, gaulois, X, sol + 6, t * 3.2, {});
    else o.spr(x, gaulois, X, sol + 6 - saut - (Math.sin(t * 2.2) > 0.3 ? 1 : 0));
    tempsQuIlFait(o, x, W, H, sol, t, pays);
  });

  const mot = motDeLaSemaine(s);
  const seul = s.creature ? modeleParId(s.creature) : null;
  return (
    <>
      <div class="rp-haut chemin-haut sem-haut">
        <div class="rp-titre">
          <Px t="La semaine du guerrier" couleur="creme" relief="cerne" classe="rp-nom" muet />
          <h3 id="semaine-titre" class="sr-only">
            La semaine du guerrier
          </h3>
        </div>
        <div class="rp-avance">
          <span class="rp-palier">
            <Px t={String(s.fait)} relief="cerne" couleur="or" classe="rp-grand" muet />
            <Px t={`sur ${JOURS}`} couleur="creme" muet />
            <span class="sr-only">
              {s.fait} {s.fait > 1 ? "jours gagnants" : "jour gagnant"} sur {JOURS}
            </span>
          </span>
          <Etiquette t={`${s.jokers} ${s.jokers > 1 ? "jokers" : "joker"}`} ton={s.jokers > 0 ? "bleu" : "rouge"} dit={`${s.jokers} ${s.jokers > 1 ? "jokers" : "joker"} sur ${JOKERS}`} />
          <p class="sem-mot" data-testid="semaine-mot">
            {mot}
          </p>
        </div>
        {avant && <BoutonDuJeu t="Ouvrir le booster d'avant" dit="Ouvrir le booster gagné dans une série d'avant" disabled={occupe} onClick={() => onOuvrir(avant)} testid="semaine-ouvrir-avant" />}
      </div>
      <section class="rp-scene chemin-scene sem-scene" style={`--e:${e};--pas:${pas};--depart:${DEPART};--place:${PLACE};--ecart:${ECART}`} aria-labelledby="semaine-titre" data-testid="semaine">
        <canvas ref={toile} class="rp-toile" aria-hidden="true" />
        <div ref={defile} class="rp-defile" tabIndex={0} role="group" aria-label="Les jours gagnants">
          <ol class="rp-paliers">
            {JOURS_DE_MARCHE.map((n) => {
              const booster = CASES_A_BOOSTER.includes(n);
              const mien = booster ? boosterDeLaCase(s, n) : null;
              const etat = n > s.fait ? "ferme" : mien ? "a-prendre" : "pris";
              return (
                <li key={n} class="rp-etape" data-etat={etat} data-prochain={n === s.fait + 1 ? "" : undefined} style={`--i:${n}`} data-testid={`semaine-${n}`}>
                  <span class="sr-only">Jour {n}</span>
                  <span class="rp-objet">
                    {booster ? <ImageEnCases cle="semaine-booster" dessin={() => paquet("surprise")} classe="rp-booster" /> : <Icone nom="victoire" classe="sem-victoire" />}
                    {etat === "pris" && <ImageEnCases cle="pass-sceau" dessin={sceauDuPalier} echelle={2} classe="rp-sceau" />}
                  </span>
                  {mien ? (
                    <BoutonDuJeu t="Ouvrir" dit={`Ouvrir le booster du jour ${n}`} disabled={occupe} onClick={() => onOuvrir(mien)} classe="pj-prendre" testid={`semaine-ouvrir-${n}`} />
                  ) : (
                    <span class="rp-plaque">
                      <Px t={booster ? "Booster" : "Victoire"} couleur={booster ? "or" : "creme"} relief="cerne" dit={`${booster ? "Un booster surprise" : "Un jour gagnant"}${etat === "pris" ? ", fait" : ""}`} />
                    </span>
                  )}
                </li>
              );
            })}
            <li class="sem-place" data-prete={s.a_choisir ? "" : undefined} data-testid={`semaine-${JOURS}`}>
              <span class="sr-only">Jour {JOURS}</span>
              <div class="sem-place-tete">
                <Px t={s.a_choisir ? "Choisissez votre créature" : seul ? "Votre créature" : "Une des cinq au bout"} couleur="or" relief="cerne" />
                {!s.a_choisir && !seul && (
                  <span class="rp-jauge">
                    <span class="hv-jauge" data-ton="or" style={`--part:${Math.min(1, s.total / JOURS_DE_LA_SAISON)}`} aria-hidden="true">
                      <i />
                    </span>
                    <small>
                      ou {JOURS_DE_LA_SAISON} jours gagnants dans la saison : {s.total} sur {JOURS_DE_LA_SAISON}
                    </small>
                  </span>
                )}
                {sept && <BoutonDuJeu t="Ouvrir" dit={`Ouvrir le booster du jour ${JOURS}`} disabled={occupe} onClick={() => onOuvrir(sept)} testid={`semaine-ouvrir-${JOURS}`} />}
              </div>
              <ul class="sem-creatures" data-seule={seul ? "" : undefined}>
                {montrees.map((id) => {
                  const nom = modeleParId(id)?.nom ?? "";
                  const mot = id === "loup" ? "Loup" : nom;
                  return (
                    <li key={id}>
                      {s.a_choisir && !s.possedes.includes(id) ? (
                        <BoutonDuJeu t={mot} dit={`Choisir : ${nom}`} onClick={() => onChoisir(id)} testid={`semaine-choisir-${id}`} />
                      ) : (
                        <>
                          <Px t={mot} couleur="creme" relief="cerne" dit={nom} />
                          {!seul && s.possedes.includes(id) && <small>à vous</small>}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          </ol>
        </div>
      </section>
    </>
  );
}
