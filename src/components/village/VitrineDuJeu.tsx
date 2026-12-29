import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { arrete } from "../jeu/HallVivant";
import { ServerError, call } from "../../lib/compte/api";
import { enCapitales, largeurFrappee, signesInconnus } from "../../lib/jeu/ecriture";
import { chercherDansLaVitrine, lireVitrine, type GauloisVitrine } from "../../lib/village/vitrine";
import { Loading, Problem, messageOf } from "../compte/common";
import { Etiquette, Px } from "../jeu/Pixels";
import { BoutonDesBoosters, FenetreDuBooster } from "./KitDesBoosters";
import { VitrineEnScene } from "./VitrineEnScene";
import { CartesDeLaVitrine, type FenetreDeLaVitrine } from "./Vitrine";

/**
 * « La vitrine » de « Mon Gaulois » en écran de jeu (21 novembre 2026, maquette validée par le pilote, dessin de Claude
 * Fable 5.2) : tous les Gaulois du clan en cartes, chacune avec sa bannière, sa finition, son familier et son nom, la
 * recherche par nom, et la carte en grand au clic, avec ses objets en cases à rareté et « où trouver cet objet ». Le pilote :
 * « je veux que tu conserves les fonctionnalités existantes du jeu comme dans la vitrine » : les cartes et leur fenêtre sont
 * celles d'avant (`Vitrine.tsx`, 15-17 novembre 2026), seul leur habit change (feuille `21-jeu-vitrine-loterie.css`, tout
 * sous `.vitrine-jeu`). L'ordre est celui du serveur (`get_village`). Depuis le 20 décembre 2026, maquette validée (idée n° 11 du conseil) :
 * le serveur classe les Gaulois par leurs points de rareté ; chaque carte porte son rang, et l'écran dit comment ils se comptent.
 */

/** Le plus large, en cases, qu'un nom écrit en pixels prend dans le ruban d'une fenêtre ; au-delà, il s'écrit en lettres du site. */
const NOM_EN_PIXELS_AU_PLUS = 150;

/**
 * La fenêtre d'un Gaulois ouvert en grand : celle des boosters (panneau du jeu, titre en ruban, croix). Un nom que l'écriture
 * en pixels ne sait pas tracer, ou trop long, s'écrit en lettres du site sous un ruban « Un Gaulois du clan » ; un lecteur
 * d'écran entend toujours le nom entier.
 */
const FenetreDuJeu: FenetreDeLaVitrine = ({ titre, onFermer, children }) => {
  const capitales = enCapitales(titre);
  const enPixels = signesInconnus(capitales).length === 0 && largeurFrappee(capitales) <= NOM_EN_PIXELS_AU_PLUS;
  return (
    <FenetreDuBooster titre={enPixels ? titre : "Un Gaulois du clan"} dit={titre} etape="vue" occupe={false} onFermer={onFermer} testid="vitrine-grand">
      <div class="vitrine-jeu-grand">
        {!enPixels && <p class="vitrine-jeu-grand-nom">{titre}</p>}
        {children}
      </div>
      <div class="bst-actions vitrine-jeu-grand-actions">
        <BoutonDesBoosters t="Fermer" onClick={onFermer} testid="vitrine-grand-fermer" />
      </div>
    </FenetreDuBooster>
  );
};

const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";
const SANS_GAULOIS: readonly GauloisVitrine[] = [];
/** Les refus qu'une nouvelle lecture ne changera pas : pas de « Réessayer ». */
const SANS_RETOUR = new Set(["not_validated", "suspended", "not_signed_in"]);

type Lecture = { kind: "attente" } | { kind: "lecture" } | { kind: "erreur"; message: string; reessayer: boolean } | { kind: "prete"; gaulois: GauloisVitrine[] };

/**
 * L'onglet « La vitrine » : lit `get_village` à sa première ouverture, puis discrètement à chaque retour (un membre a pu
 * changer sa tenue, son familier ou sa bannière) ; une relecture qui échoue garde les cartes à l'écran. Le serveur décide de
 * qui la voit : un compte validé ou de l'encadrement.
 */
export default function VitrineDuJeu({ actif }: { actif: boolean }) {
  const [lecture, setLecture] = useState<Lecture>({ kind: "attente" });
  // La recherche par nom : ce qu'on a tapé. Les cartes qui ne correspondent pas se retirent ; l'ordre ne change pas.
  const [cherche, setCherche] = useState("");
  const tous = lecture.kind === "prete" ? lecture.gaulois : SANS_GAULOIS;
  const trouves = useMemo(() => chercherDansLaVitrine(tous, cherche), [tous, cherche]);

  // Sur une page, les cartes défilent de gauche à droite : la molette les pousse aussi.
  const bande = useRef<HTMLDivElement>(null);
  const prete = lecture.kind === "prete";
  useEffect(() => {
    const el = bande.current;
    if (!el) return undefined;
    const molette = (e: WheelEvent): void => {
      const liste = el.querySelector(".vitrine-cartes");
      if (!liste || liste.scrollWidth <= liste.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const avant = liste.scrollLeft;
      liste.scrollLeft += e.deltaY;
      if (liste.scrollLeft !== avant) e.preventDefault();
    };
    el.addEventListener("wheel", molette, { passive: false });
    return () => el.removeEventListener("wheel", molette);
  }, [prete]);

  const lire = async (discret: boolean) => {
    if (!discret) setLecture({ kind: "lecture" });
    try {
      const gaulois = lireVitrine(await call<unknown>("get_village"));
      if (gaulois) setLecture({ kind: "prete", gaulois });
      else if (!discret) setLecture({ kind: "erreur", message: ILLISIBLE, reessayer: true });
    } catch (e) {
      if (!discret) setLecture({ kind: "erreur", message: messageOf(e), reessayer: !(e instanceof ServerError && SANS_RETOUR.has(e.code)) });
    }
  };

  useEffect(() => {
    if (actif) void lire(lecture.kind === "prete");
  }, [actif]);

  if (lecture.kind !== "prete") {
    return (
      <div class="vitrine-jeu" data-testid="vitrine-jeu">
        <div class="vitrine-jeu-attente jeu-ecran-cadre jeu-n9">
          {lecture.kind === "erreur" ? <Problem message={lecture.message} onRetry={lecture.reessayer ? () => void lire(false) : undefined} /> : <Loading label="Lecture de la vitrine…" />}
        </div>
      </div>
    );
  }
  const defiler = (sens: number): void => bande.current?.querySelector(".vitrine-cartes")?.scrollBy({ left: sens * bande.current.clientWidth * 0.7, behavior: arrete() ? "auto" : "smooth" });
  const compte = `${trouves.length} sur ${tous.length}`;
  const classee = tous.some((g) => g.rang !== undefined);
  return (
    <div class="vitrine-jeu" data-testid="vitrine-jeu">
      <VitrineEnScene
        gaulois={tous}
        voir={(g) => {
          setCherche("");
          requestAnimationFrame(() => document.querySelectorAll<HTMLButtonElement>('.vitrine-jeu [data-testid="vitrine-ouvrir"]')[tous.indexOf(g)]?.click());
        }}
      />
      <div class="vitrine-jeu-barre">
      <div class="vitrine-jeu-recherche">
        <label for="vitrine-cherche" class="vitrine-jeu-etiquette">
          <Px t="Chercher un Gaulois" couleur="doux" muet />
          <span class="sr-only">Chercher un Gaulois</span>
        </label>
        <input id="vitrine-cherche" type="search" class="vitrine-jeu-champ" value={cherche} onInput={(e) => setCherche(e.currentTarget.value)} autocomplete="off" spellcheck={false} data-testid="vitrine-cherche" />
        {cherche.trim() !== "" && (
          <p class="vitrine-jeu-compte" role="status" data-testid="vitrine-compte">
            <Px t={compte} dit={compte} />
          </p>
        )}
      </div>
      {classee && (
        <details class="fold vitrine-jeu-regle" data-testid="vitrine-regle">
          <summary>Classée par points de rareté</summary>
          <p>
            Chaque objet payant de la garde-robe et chaque familier compte une fois : 1 point pour un commun, 2 pour un peu commun, 4 pour un épique, 8 pour un mystique, 16 pour un légendaire ou un
            objet de saison, 32 pour un divin. Les objets gratuits ne comptent pas. Le serveur fait le compte ; deux Gaulois à égalité ont le même rang.
          </p>
        </details>
      )}
      </div>
      <div class="vitrine-bande" ref={bande}>
        <button type="button" class="vitrine-fleche" aria-label="Les cartes d'avant" onClick={() => defiler(-1)}>
          <i aria-hidden="true" />
        </button>
      <CartesDeLaVitrine gaulois={trouves} enGrand Fenetre={FenetreDuJeu} moi={<Etiquette t="Moi" ton="rouge" classe="vitrine-moi" dit="Moi" />} rang={(n) => <Etiquette t={n === 1 ? "1er" : `${n}e`} ton={n <= 3 ? "or" : "bleu"} classe="vitrine-rang" />} />
        <button type="button" class="vitrine-fleche" aria-label="Les cartes d'après" onClick={() => defiler(1)}>
          <i aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
