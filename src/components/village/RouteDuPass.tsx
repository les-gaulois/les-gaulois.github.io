import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { RARETES_DES_OBJETS, type Tenue } from "../../lib/gaulois";
import { sceauDuPalier } from "../../lib/jeu/pass-forge";
import { albumDuPalier } from "../../lib/village/album-pochette";
import type { MonSentier, ObjetPossede, PalierDuSentier } from "../../lib/village/contrat";
import { objetPayant } from "../../lib/village/ecran-boutique";
import { datesDeLaSaison, joursEnMots, rareteDuPalier, seuilEnMots } from "../../lib/village/ecran-pass";
import { etatDuPalier, jourEnMots, joursRestants, messageDuRefusDuSentier, motPas, palierAtteint, versLeSuivant } from "../../lib/village/sentier";
import { arrete, toileDe } from "../jeu/HallVivant";
import { Etiquette, Icone, Px } from "../jeu/Pixels";
import { echelleDeScene, useToileDeScene } from "../jeu/toile-de-scene";
import { AlbumDePochette } from "./AlbumPochette";
import { BoutonDuJeu } from "./BoutiqueDuJeu";
import { ImageEnCases } from "./ImageEnCases";
import InsigneDeSaison from "./InsigneDeSaison";
import { BoosterDuPalier, Vignette, nombreDObjets } from "./Sentier";
import type { DessinDuSentier } from "./SentierDessins";

/**
 * Validé le 29 décembre 2026 : le pass est la route de la scène de l'accueil, qu'on parcourt. La plaine défile en trois
 * plans, une borne par palier, son booster au-dessus, et le Gaulois du membre marche jusqu'à sa place, sa bannière au poing.
 * Les paliers restent une vraie liste, avec leurs vrais boutons, posée sur la toile.
 */
const HAUT = 176;
/** Les cases entre deux bornes, et avant la première. */
const PAS = 78;
const DEPART = 40;
const VENUE = 2.4;

export function RouteDuPass({
  sentier,
  tenue,
  decor,
  banniere,
  occupe,
  inventaire,
  insigne,
  onPrendre,
  children,
}: {
  sentier: MonSentier;
  tenue: Tenue | null;
  decor: DessinDuSentier | null;
  banniere: string | null;
  occupe: boolean;
  inventaire: readonly ObjetPossede[] | null;
  insigne: boolean;
  onPrendre: (p: PalierDuSentier) => void;
  children?: ComponentChildren;
}) {
  const saison = sentier.saison!;
  const atteint = palierAtteint(sentier.pas, saison);
  const suivant = versLeSuivant(sentier.pas, saison);
  const part = suivant ? suivant.fait / suivant.cible : 0;
  const toile = useRef<HTMLCanvasElement>(null);
  const defile = useRef<HTMLDivElement>(null);
  const [e, setE] = useState(3);
  const moi = DEPART + Math.min(atteint + part, saison.paliers) * PAS;
  const gaulois = useMemo(() => (tenue ? toileDe(tenue) : null), [tenue]);
  const etendard = useMemo(() => {
    if (!decor) return null;
    const c = document.createElement("canvas");
    c.width = decor.largeur;
    c.height = decor.hauteur;
    const x = c.getContext("2d")!;
    decor.cases.forEach((k, i) => {
      if (!k) return;
      x.fillStyle = k;
      x.fillRect(i % decor.largeur, Math.floor(i / decor.largeur), 1, 1);
    });
    return c;
  }, [decor]);
  const raretes = useMemo(() => sentier.paliers.map((p) => rareteDuPalier(p.rarete, p.palier === saison.paliers && !!saison.objet)), [sentier.paliers, saison]);
  const etats = sentier.paliers.map((p) => etatDuPalier(p, atteint));
  const debut = useRef<number | null>(null);

  /** Ramène la vue sur le Gaulois, un peu à gauche du milieu. */
  const versMoi = useCallback(
    (doux: boolean): void => {
      const d = defile.current;
      if (d) d.scrollTo({ left: moi * e - d.clientWidth * 0.36, behavior: doux && !arrete() ? "smooth" : "auto" });
    },
    [moi, e],
  );
  useEffect(() => {
    const d = defile.current;
    if (!d) return;
    const mesurer = (): void => setE(echelleDeScene(d.clientHeight, HAUT));
    mesurer();
    const taille = new ResizeObserver(mesurer);
    taille.observe(d);
    return () => taille.disconnect();
  }, []);
  useEffect(() => versMoi(false), [versMoi]);

  useToileDeScene(toile, HAUT, (o, x, W, H, t, ech) => {
    debut.current ??= t;
    const cam = (defile.current?.scrollLeft ?? 0) / ech;
    const sol = H - Math.round(H * 0.2);
    // Le ciel et la plaine, qui glissent moins vite que la route.
    const f = o.fond("p5-plaine");
    if (f.complete && f.naturalWidth) {
      const k = Math.max(1, Math.ceil(H / 360));
      const w = 640 * k;
      const glisse = cam * 0.25 + t * 0.6;
      for (let i = 0; i <= W / w + 1; i++) x.drawImage(f, Math.round(i * w - (glisse % w)), H - 360 * k, w, 360 * k);
    }
    // Les ombres des nuages passent sur les blés.
    for (let i = 0; i < 3; i++) {
      const X = ((((o.rn(i) * (W + 300) + t * (5 + i * 2) - cam * 0.4) % (W + 300)) + W + 300) % (W + 300)) - 150;
      x.fillStyle = "#6b470c24";
      x.beginPath();
      x.ellipse(X, sol - 30 - i * 26, 90 + i * 20, 11, 0, 0, 7);
      x.fill();
    }
    const terre = x.createLinearGradient(0, sol - 4, 0, H);
    terre.addColorStop(0, "#d9ab63");
    terre.addColorStop(0.5, "#b98244");
    terre.addColorStop(1, "#8a5a2c");
    x.fillStyle = terre;
    x.fillRect(0, sol - 4, W, H - sol + 4);
    // La part faite de la route : un tapis d'or jusqu'à lui.
    const ici = Math.round(moi - cam);
    x.fillStyle = "#ffcb3a";
    x.fillRect(Math.round(-cam), sol, Math.max(0, ici + Math.round(cam)), 9);
    x.fillStyle = "#fff1a8";
    x.fillRect(Math.round(-cam), sol, Math.max(0, ici + Math.round(cam)), 1);
    x.fillStyle = "#c98f12";
    x.fillRect(Math.round(-cam), sol + 8, Math.max(0, ici + Math.round(cam)), 1);
    const eclat = ((t * 60) % (moi + 60)) - 30;
    x.fillStyle = "#ffffffb0";
    if (eclat < moi) x.fillRect(Math.round(eclat - cam), sol + 1, 14, 7);
    // Les pierres et les herbes du bord, qui se couchent au vent.
    for (let i = 0; i < W / 46 + 2; i++) {
      const q = Math.floor(cam / 46) + i;
      x.fillStyle = "#7a4f27";
      const X = Math.round(q * 46 - cam + o.rn(q) * 30);
      const Y = Math.round(sol + 14 + o.rn(q + 3) * (H - sol - 20));
      x.fillRect(X, Y + 1, 5, 2);
      x.fillStyle = "#e6c79a";
      x.fillRect(X, Y, 4, 2);
    }
    for (let i = 0; i < W / 4 + 2; i++) {
      const q = Math.floor(cam / 4) + i;
      const X = Math.round(q * 4 - cam);
      const z = 4 + Math.round(o.rn(q) * 7);
      const vent = Math.round(Math.sin(t * 1.6 + q * 0.12) * 1.4);
      x.fillStyle = o.rn(q + 7) < 0.4 ? "#c98f2c" : o.rn(q + 7) < 0.75 ? "#e8b84a" : "#8fa83c";
      x.fillRect(X, sol - 4 - z, 1, z);
      x.fillRect(X + vent, sol - 6 - z, 2, 3);
    }
    // Une borne par palier ; derrière le booster à prendre, sa lumière tourne.
    sentier.paliers.forEach((p, i) => {
      const X = Math.round(DEPART + p.palier * PAS - cam);
      if (X < -60 || X > W + 60) return;
      const col = o.COUL[raretes[i]!] ?? "#ffffff";
      const Y = sol - 82;
      if (etats[i] === "a-prendre") o.rayons(x, X, Y, 58, t * 1.6, col, 0.7, 14);
      o.lueur(x, X, Y, etats[i] === "a-prendre" ? 46 : 34, col, etats[i] === "pris" ? 0.2 : 0.5 + 0.12 * Math.sin(t * 2 + i));
      if (p.palier === saison.paliers) o.rayons(x, X, Y, 72, t, "#ffd23f", 0.55, 16);
      o.borne(x, X, sol + 1, p.palier, p.palier <= atteint, 9);
    });
    // Le Gaulois : il arrive en marchant, puis attend, et saute de temps en temps.
    if (gaulois) {
      const u = arrete() ? 1 : Math.min(1, (t - debut.current) / VENUE);
      const X = moi - 110 * (1 - u) - cam;
      const saut = u >= 1 && t % 5 < 0.45 ? Math.sin(((t % 5) / 0.45) * Math.PI) * 9 : 0;
      const Y = sol + 6;
      o.ombre(x, X, Y, 17, 0.4);
      if (etendard) {
        // Sa bannière flotte à la hampe, tranche par tranche.
        const l = 38;
        const h = Math.round((l * etendard.height) / etendard.width);
        const hx = Math.round(X - 17);
        const hy = Math.round(Y - 62 - saut);
        x.fillStyle = "#4a2a12";
        x.fillRect(hx, hy, 2, 60);
        x.fillStyle = "#ffcb3a";
        x.fillRect(hx - 1, hy - 3, 4, 4);
        for (let i = 0; i < l; i += 2) {
          const dy = Math.round(Math.sin(t * 4 - i * 0.16) * (i / l) * 4);
          x.drawImage(etendard, (i / l) * etendard.width, 0, (2 / l) * etendard.width, etendard.height, hx - 2 - i, hy + 1 + dy, 2, h);
        }
      }
      if (u < 1) o.marcher(x, gaulois, X, Y, t * 3.2, {});
      else o.spr(x, gaulois, X, Y - saut - (Math.sin(t * 2.2) > 0.3 ? 1 : 0));
    }
    // Le pollen dans la lumière.
    for (let i = 0; i < 26; i++) {
      const u = (t * 0.05 + o.rn(i)) % 1;
      x.globalAlpha = Math.sin(u * Math.PI) * 0.9;
      x.fillStyle = "#fff6da";
      x.fillRect(Math.round((((o.rn(i + 4) * W + t * 9 - cam * 0.6) % W) + W) % W), Math.round(sol - 6 - u * (sol - 20) + Math.sin(t + i) * 4), 1 + (i % 2), 1);
    }
    x.globalAlpha = 1;
  });

  // On tire la route à la souris, comme on la fait défiler au doigt.
  const prise = useRef<{ x: number; gauche: number; bouge: boolean } | null>(null);
  const reste = joursRestants(sentier.jour, saison.fin);
  const objet = saison.objet ? objetPayant(saison.objet.emplacement, saison.objet.objet) : null;
  const pousser = (sens: number): void => defile.current?.scrollBy({ left: sens * PAS * e * 3, behavior: arrete() ? "auto" : "smooth" });
  return (
    <section class="rp-cadre" aria-label={`La route de la ${saison.nom.toLowerCase()}`} data-testid="sentier-tete">
      <div class="rp-haut">
        <div class="rp-titre">
          <Px t="Pass" couleur="creme" relief="cerne" classe="rp-nom" muet />
          <span class="rp-dates">
            <Px t={saison.nom} couleur="or" relief="ombre" dit={saison.nom} />
            <small>{datesDeLaSaison(saison)}</small>
          </span>
          {!saison.finie && <Etiquette t={joursEnMots(reste)} ton="rouge" dit={`Jusqu'au ${jourEnMots(saison.fin)}, ${joursEnMots(reste)}`} />}
        </div>
        <div class="rp-avance">
          <span class="rp-palier" data-testid="sentier-palier">
            <Icone nom="xp" classe="rp-xp" />
            <Px t={String(atteint)} relief="cerne" couleur="creme" classe="rp-grand" muet />
            <Px t={`sur ${saison.paliers}`} couleur="creme" muet />
            <span class="sr-only">
              Palier {atteint} sur {saison.paliers}
            </span>
          </span>
          {suivant && !saison.finie ? (
            <span class="rp-jauge" data-testid="sentier-suivant">
              <span class="hv-jauge" data-ton="or" style={`--part:${part}`} aria-hidden="true">
                <i />
              </span>
              <small>
                {motPas(suivant.reste)} avant le palier {suivant.palier}
                <span class="sr-only">
                  , <span data-testid="sentier-pas">{sentier.pas}</span> XP en tout
                </span>
              </small>
            </span>
          ) : (
            saison.finie && (
              <small data-testid="sentier-finie">
                Finie le {jourEnMots(saison.fin)}
                {saison.prendre_jusqu_au ? ` : vos objets se prennent jusqu'au ${jourEnMots(saison.prendre_jusqu_au)}` : ""}.
              </small>
            )
          )}
        </div>
        {objet && (
          <button type="button" class="rp-tresor" onClick={() => defile.current?.scrollTo({ left: 99999, behavior: arrete() ? "auto" : "smooth" })} data-testid={insigne ? "sentier-insigne" : "sentier-objet-de-saison"}>
            <span class="rp-tresor-image" aria-hidden="true">
              <Vignette refObjet={objet} place={56} />
            </span>
            <span class="rp-tresor-mots">
              <Px t={insigne ? "Insigne obtenu" : `Palier ${saison.paliers}`} couleur="or" relief="ombre" />
              <small>{objet.fiche.nom} et son insigne</small>
            </span>
            <InsigneDeSaison saison={saison.id} echelle={2} />
          </button>
        )}
      </div>
      {!sentier.peut_avancer && (
        <p class="pj-raison" data-testid="sentier-raison">
          {messageDuRefusDuSentier("not_validated")}
        </p>
      )}
      <div class="rp-scene" style={`--e:${e};--pas:${PAS};--depart:${DEPART}`}>
        <canvas ref={toile} class="rp-toile" aria-hidden="true" />
        <div
          ref={defile}
          class="rp-defile"
          onPointerDown={(ev) => {
            if (ev.pointerType === "mouse" && ev.button === 0) prise.current = { x: ev.clientX, gauche: ev.currentTarget.scrollLeft, bouge: false };
          }}
          onPointerMove={(ev) => {
            const p = prise.current;
            if (!p) return;
            if (Math.abs(ev.clientX - p.x) > 5) p.bouge = true;
            if (p.bouge) ev.currentTarget.scrollLeft = p.gauche - (ev.clientX - p.x);
          }}
          onPointerUp={() => (prise.current = null)}
          onPointerLeave={() => (prise.current = null)}
        >
          <ol class="rp-paliers" aria-label="Les paliers" data-testid="sentier-paliers">
            {sentier.paliers.map((p, i) => (
              <Etape key={p.palier} palier={p} etat={etats[i]!} rarete={raretes[i]!} seuil={p.palier * saison.pas_par_palier} objetDeSaison={p.palier === saison.paliers ? objet : null} occupe={occupe || !sentier.peut_avancer} inventaire={inventaire} onPrendre={() => onPrendre(p)} />
            ))}
          </ol>
        </div>
        <button type="button" class="rp-fleche" data-sens="avant" aria-label="Paliers d'avant" onClick={() => pousser(-1)}>
          <i />
        </button>
        <button type="button" class="rp-fleche" data-sens="apres" aria-label="Paliers d'après" onClick={() => pousser(1)}>
          <i />
        </button>
        <div class="rp-pied">
          <BoutonDuJeu t="Mon Gaulois" dit="Revenir à mon Gaulois sur la route" bleu onClick={() => versMoi(true)} testid="sentier-vers-moi" />
          {banniere && <span class="sr-only" data-testid="sentier-banniere">Votre Gaulois porte la bannière {banniere}.</span>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Un palier au-dessus de sa borne : son booster et son album, son objet une fois pris, ou l'objet de la saison. */
function Etape({
  palier,
  etat,
  rarete,
  seuil,
  objetDeSaison,
  occupe,
  inventaire,
  onPrendre,
}: {
  palier: PalierDuSentier;
  etat: ReturnType<typeof etatDuPalier>;
  rarete: ReturnType<typeof rareteDuPalier>;
  seuil: number;
  objetDeSaison: ReturnType<typeof objetPayant>;
  occupe: boolean;
  inventaire: readonly ObjetPossede[] | null;
  onPrendre: () => void;
}) {
  const pris = palier.pris ? objetPayant(palier.pris.emplacement, palier.pris.objet) : null;
  const lireAlbum = useCallback(() => albumDuPalier(palier.palier, palier.rarete, inventaire), [palier.palier, palier.rarete, inventaire]);
  return (
    <li class="rp-etape" data-etat={etat} data-rarete={rarete} style={`--i:${palier.palier % 7}`} title={pris?.fiche.nom ?? objetDeSaison?.fiche.nom} data-testid={`palier-${palier.palier}`}>
      <span class="sr-only">Palier {palier.palier}</span>
      <span class="rp-objet">
        {etat === "pris" ? (
          <>
            {palier.pris && <Vignette refObjet={palier.pris} place={84} />}
            <ImageEnCases cle="pass-sceau" dessin={sceauDuPalier} echelle={2} classe="rp-sceau" />
            <span class="sr-only">{pris ? `${pris.fiche.nom}, pris` : "pris"}</span>
          </>
        ) : objetDeSaison ? (
          <>
            <Vignette refObjet={objetDeSaison} place={96} />
            <span class="sr-only">{objetDeSaison.fiche.nom}, l'objet de la saison, et son insigne</span>
          </>
        ) : (
          <AlbumDePochette lireAlbum={lireAlbum} nombre={nombreDObjets(palier.rarete)} nom={`Voir ce que peut donner le booster du palier ${palier.palier}, un objet ${RARETES_DES_OBJETS[palier.rarete].nom.toLowerCase()}`} testid={`palier-${palier.palier}`}>
            <BoosterDuPalier rarete={rarete} classe="rp-booster" />
          </AlbumDePochette>
        )}
      </span>
      {etat === "a-prendre" ? (
        <BoutonDuJeu t="Ouvrir" dit={objetDeSaison ? `Ouvrir le booster du palier ${palier.palier}, qui donne ${objetDeSaison.fiche.nom}` : `Ouvrir le booster du palier ${palier.palier}`} disabled={occupe} onClick={onPrendre} testid={`palier-prendre-${palier.palier}`} />
      ) : (
        <span class="rp-plaque">
          <Px t={RARETES_DES_OBJETS[rarete].nom} couleur={rarete === "saison" ? "or" : rarete} relief="cerne" />
          {etat !== "pris" && <small>{seuilEnMots(seuil)}</small>}
        </span>
      )}
    </li>
  );
}
