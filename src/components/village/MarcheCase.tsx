import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { basePath, call } from "../../lib/compte/api";
import { casesDuStatere, type TailleStatere } from "../../../supabase/functions/code-discord/statere";
import { fmtInt } from "../../lib/format";
import { nombre } from "../../lib/village/ecran-boutique";
import { vignetteDeLObjet } from "../../lib/gaulois";
import type { IdDeCadre } from "../../lib/village/cadres";
import { finitionParId } from "../../lib/village/cartes";
import { NOMS_DES_GENRES, cleDuCosmetique, estCosmetique, estUnCadre, type ChoseDuMarche, type CosmetiqueDuMarche, type ObjetDuMarche } from "../../lib/village/ecran-marche";
import { Toile } from "./PlaceToile";
import { cleDeLObjet } from "../../lib/village/fonds-objets";
import { CarteDeCosmetique } from "./CarteDeCosmetique";
import { VignetteDuCadre } from "./Cadres";
import { VignetteDeLaFinition } from "./Cartes";
import { BANNIERE_CHOISIE, charger as chargerLesBannieres } from "./Bannieres";
import { peindre } from "./BoutiquePixels";

/** La pièce, en pixels nets : décorative, le mot « statères » est écrit ou dit à côté. */
export function Piece({ taille = 16, echelle = 1 }: { taille?: TailleStatere; echelle?: number }) {
  const cases = useMemo(() => casesDuStatere(taille), [taille]);
  return <Toile largeur={taille} hauteur={taille} cases={cases} echelle={echelle} class="marche-piece" />;
}

/** Un prix : la pièce et le nombre ; « statères » est dit aux lecteurs d'écran. */
export function Prix({ valeur, class: classe = "" }: { valeur: number; class?: string }) {
  return (
    <span class={`marche-prix tnum ${classe}`}>
      <Piece />
      {nombre(valeur)}
      <span class="sr-only"> {Math.abs(valeur) > 1 ? "statères" : "statère"}</span>
    </span>
  );
}

/** Sous la carte : le nombre d'exemplaires (« 3 exemplaires », « 2 doubles ») et quelques mots de plus ; rien, sinon. */
function etatDeLaCase(quantite: number | undefined, mot: string, mention: string | undefined) {
  const plusieurs = quantite !== undefined && quantite > 1;
  if (!plusieurs && !mention) return null;
  return (
    <>
      {plusieurs && (
        <span class="marche-case-nombre tnum">
          {fmtInt(quantite)} {mot}
        </span>
      )}
      {mention && <span class="marche-case-nombre">{mention}</span>}
    </>
  );
}

/**
 * La bannière que le membre montre, lue une fois pour la page ; `null` s'il n'en montre pas. Une lecture qui échoue n'est
 * pas gardée (la prochaine carte relit), et un changement de bannière (`BANNIERE_CHOISIE`) la fait relire.
 */
let banniereDuMembre: Promise<HTMLImageElement | null> | null = null;
let changementEcoute = false;
function lireLaBanniereDuMembre(): Promise<HTMLImageElement | null> {
  // Un seul écouteur pour la page, posé avant ceux des cartes : il vide la bannière gardée, puis chaque carte la relit, une
  // seule lecture pour toutes.
  if (!changementEcoute && typeof window !== "undefined") {
    changementEcoute = true;
    window.addEventListener(BANNIERE_CHOISIE, () => {
      banniereDuMembre = null;
    });
  }
  banniereDuMembre ??= call<unknown>("get_mes_bannieres").then(
    (reponse) => {
      const porte = typeof reponse === "object" && reponse !== null ? (reponse as { porte?: unknown }).porte : null;
      if (typeof porte !== "string" || !/^[a-z]+(-[a-z]+)*$/.test(porte)) return null;
      return new Promise<HTMLImageElement | null>((resoudre) => {
        const image = new Image();
        image.onload = () => resoudre(image);
        image.onerror = () => resoudre(null);
        image.src = `${basePath()}/bannieres/${porte}.png`;
      });
    },
    () => {
      banniereDuMembre = null;
      return null;
    },
  );
  return banniereDuMembre;
}

function useBanniereDuMembre(): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let vivant = true;
    const lire = () =>
      void lireLaBanniereDuMembre().then((i) => {
        if (vivant) setImage(i);
      });
    lire();
    window.addEventListener(BANNIERE_CHOISIE, lire);
    return () => {
      vivant = false;
      window.removeEventListener(BANNIERE_CHOISIE, lire);
    };
  }, []);
  return image;
}

/**
 * Une bannière de la boutique au marché (30 novembre 2026) : son dessin, celui du rayon des bannières, sans Gaulois. Le
 * catalogue des bannières pèse lourd : il se charge à la demande, une fois pour la page (`charger` de Bannieres.tsx) ; avant,
 * la carte garde son fond.
 */
function VignetteDeBanniere({ id }: { id: string }) {
  const [lib, setLib] = useState<Awaited<ReturnType<typeof chargerLesBannieres>> | null>(null);
  useEffect(() => {
    let vivant = true;
    void chargerLesBannieres().then(
      (l) => {
        if (vivant) setLib(l);
      },
      () => undefined,
    );
    return () => {
      vivant = false;
    };
  }, []);
  const vignette = useMemo(() => lib?.vignetteDeLaBanniere(id) ?? null, [lib, id]);
  const toile = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (vignette) peindre(toile.current, vignette.largeur, vignette.hauteur, vignette.cases);
  }, [vignette]);
  return vignette ? <canvas ref={toile} width={vignette.largeur} height={vignette.hauteur} class="pixels" aria-hidden="true" /> : null;
}

/**
 * L'image fixe d'un cadre ou d'un effet, celle des rayons Cadres et Cartes : posée sur la bannière que le membre montre,
 * comme dans ces rayons, sinon sur le fond marine. Une bannière de la boutique : son propre dessin.
 */
export function ImageDuCosmetique({ chose }: { chose: CosmetiqueDuMarche }) {
  const banniere = useBanniereDuMembre();
  if (chose.emplacement === "banniere") return <VignetteDeBanniere id={chose.objet} />;
  if (estUnCadre(chose)) return <VignetteDuCadre cadre={chose.objet as IdDeCadre} banniere={banniere} />;
  const finition = finitionParId(chose.objet);
  return finition ? <VignetteDeLaFinition finition={finition} banniere={banniere} /> : null;
}

/**
 * La carte d'un cadre ou d'un effet du marché : la carte des cosmétiques que son image couvre toute, comme dans les rayons
 * Cadres et Cartes (`VignetteDuCadre`, `VignetteDeLaFinition`), sur la bannière du membre.
 * `quantite` : ses doubles, écrits sous la carte à partir de deux.
 */
function CaseCosmetique({ chose, quantite, mention }: { chose: CosmetiqueDuMarche; quantite?: number; mention?: string }) {
  const image = <ImageDuCosmetique chose={chose} />;
  return (
    <CarteDeCosmetique
      nom={chose.nom}
      rarete={chose.rarete}
      cle={cleDuCosmetique(chose)}
      dessin={null}
      effets={null}
      type={NOMS_DES_GENRES[chose.emplacement].un}
      imagePleine
      image={image}
      etat={etatDeLaCase(quantite, "doubles", mention)}
    />
  );
}

/** La carte d'un objet de la garde-robe : son dessin en cases sur sa scène. */
function CaseDeLObjet({ objet, quantite, mention }: { objet: ObjetDuMarche; quantite?: number; mention?: string }) {
  const vignette = useMemo(() => vignetteDeLObjet(objet.emplacement, objet.objet), [objet.emplacement, objet.objet]);
  return <CarteDeCosmetique nom={objet.nom} rarete={objet.rarete} cle={cleDeLObjet(objet.emplacement, objet.objet)} dessin={vignette} etat={etatDeLaCase(quantite, "exemplaires", mention)} />;
}

/**
 * La carte d'une chose du marché : la carte des cosmétiques, modèle unique (28 novembre 2026), pour un objet, un cadre ou un
 * effet. `quantite` : le nombre d'exemplaires (les doubles, pour un cadre ou un effet), écrit sous la carte à partir de deux.
 * `mention` : quelques mots de plus sous la carte.
 */
export function CaseObjet({ objet, quantite, mention }: { objet: ChoseDuMarche; quantite?: number; mention?: string }) {
  return estCosmetique(objet) ? <CaseCosmetique chose={objet as CosmetiqueDuMarche} quantite={quantite} mention={mention} /> : <CaseDeLObjet objet={objet as ObjetDuMarche} quantite={quantite} mention={mention} />;
}
