import type { ComponentChildren } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useRef } from "preact/hooks";
import { suivreLaCarte } from "../village/lumiere-des-cartes";
import type { NomDeGrandeIcone } from "../../lib/jeu/icones";
import type { TabItem } from "../compte/Onglets";
import { Etiquette, Icone, PetiteIcone, Px } from "./Pixels";

/**
 * Le hall du jeu « Mon Gaulois » (28 novembre 2026, maquette « A · Le hall » choisie par le pilote, qui voulait les boutons
 * « intégrés dans la page Ma carte, que ça ressemble davantage à un jeu ») : « Ma carte » est l'écran d'accueil du jeu, et
 * les autres parties s'ouvrent de tuiles posées autour de la carte, faites des pièces du kit (le bouton étiré, l'icône, le
 * mot) : à gauche, celles du Gaulois (`AileDuHall`) ; sous « Mes chiffres », celles où l'on joue (`JouerDuHall`), le duel en
 * grand bouton d'or. Sur les autres écrans, le bouton « Ma carte » de la barre du jeu ramène au hall (`VersLeHall`). Le hall
 * a remplacé le menu en colonne (MenuDuJeu.tsx, 21 novembre 2026) et sa rangée d'icônes du bas sur téléphone.
 *
 * Ce qui attend derrière une partie (objets du pass à prendre, boosters gagnés, jours avant le tirage, « Nouveau ») se dit en
 * étiquette dessinée sur sa tuile, et en toutes lettres aux lecteurs d'écran.
 */
export interface PartieDuJeu extends TabItem {
  /** Le dessin de la partie, parmi les icônes du kit. */
  dessin?: NomDeGrandeIcone;
  /** Ou son dessin fait dans la page (une adresse d'image pour `--i`) : celui du duel, dessiné avec ses écrans. */
  image?: string;
  /** Le mot écrit sur sa tuile, en capitales du kit. */
  mot: string;
  /** La tuile d'or, plus grande : l'action du hall (le duel). */
  or?: boolean;
  /** La tuile rouge : l'appel du clan, écrit en grand, sans icône (28 novembre 2026, demande du pilote). */
  rouge?: boolean;
  /** Une image vivante à la place de l'icône (la vitrine : de vrais Gaulois du clan). Décorative. */
  vignette?: ComponentChildren;
}

/**
 * Une tuile du hall, au niveau des cartes des cosmétiques (28 novembre 2026, demande du pilote) : la même lumière
 * (`suivreLaCarte`) la fait pencher sous le pointeur, glisser un reflet sur son icône et son mot, et flotter l'icône
 * devant un halo de sa couleur. Au repos, rien ne penche : la tuile reste nette. La lumière ne change aucune valeur.
 */
function Tuile({ p, onSelect }: { p: PartieDuJeu; onSelect: (id: string) => void }) {
  const nombre = p.count && p.count.value > 0 ? p.count : null;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => (ref.current ? suivreLaCarte(ref.current, false) : undefined), []);
  return (
    <button ref={ref} type="button" class={`jeu-btn ${p.or ? "jeu-tuile-or" : p.rouge ? "jeu-btn-rouge jeu-tuile-rouge" : "jeu-btn-clair"} jeu-n9 jeu-tuile`} data-testid={`hall-${p.id}`} data-partie={p.id} onClick={() => onSelect(p.id)}>
      <span class="jeu-tuile-halo" aria-hidden="true" />
      {p.vignette ? (
        <span class="jeu-tuile-vignette" aria-hidden="true">
          {p.vignette}
        </span>
      ) : p.image ? (
        <i class="jeu-ic jeu-tuile-ic" style={`--i:${p.image}`} aria-hidden="true" />
      ) : (
        p.dessin && <Icone nom={p.dessin} classe="jeu-tuile-ic" />
      )}
      {/* Sur l'or, l'écriture est à l'encre ; sur le rouge, crème cernée ; sur le clair (blanc-gris depuis le 28 novembre
          2026), en gris foncé. */}
      <Px t={p.mot} couleur={p.or ? "encre" : p.rouge ? "creme" : "gris"} relief={p.rouge ? "cerne" : "plat"} muet />
      <span class="sr-only">{p.label}</span>
      {nombre && <Etiquette t={nombre.text ?? String(nombre.value)} ton={nombre.tone === "vif" ? "rouge" : "or"} dit={`, ${nombre.words}`} classe={`jeu-tuile-nombre ${nombre.text ? "jeu-tuile-mots" : ""}`} />}
      <span class="jeu-tuile-lumiere" aria-hidden="true" />
    </button>
  );
}

/** Les tuiles du Gaulois, à gauche de la carte (sous elle sur téléphone). */
export function AileDuHall({ parties, onSelect }: { parties: readonly PartieDuJeu[]; onSelect: (id: string) => void }) {
  return (
    <nav class="jeu-aile" aria-label="Mon Gaulois" data-testid="hall-aile">
      {parties.map((p) => (
        <Tuile key={p.id} p={p} onSelect={onSelect} />
      ))}
    </nav>
  );
}

/** Les tuiles où l'on joue, sous « Mes chiffres » (sous la carte sur téléphone) : le duel d'abord, en or. */
export function JouerDuHall({ parties, onSelect }: { parties: readonly PartieDuJeu[]; onSelect: (id: string) => void }) {
  if (parties.length === 0) return null;
  return (
    <nav class="jeu-jouer" aria-label="Jouer" data-testid="hall-jouer">
      {parties.map((p) => (
        <Tuile key={p.id} p={p} onSelect={onSelect} />
      ))}
    </nav>
  );
}

/**
 * Les tuiles du clan, sous celles où l'on joue (28 novembre 2026) : ce qui était au QG, entré dans le jeu. « Ensemble » (les
 * appels des salons, « Ce soir je joue », le vocal, le prochain événement), « Pari » (l'objectif et le pronostic misé de la
 * semaine), « Conseil » (les votes et la boîte à idées).
 */
export function ClanDuHall({ parties, onSelect }: { parties: readonly PartieDuJeu[]; onSelect: (id: string) => void }) {
  if (parties.length === 0) return null;
  return (
    <nav class="jeu-clan" aria-label="Le clan" data-testid="hall-clan">
      {parties.map((p) => (
        <Tuile key={p.id} p={p} onSelect={onSelect} />
      ))}
    </nav>
  );
}

/**
 * La tuile « APPEL », seule dans son groupe (28 novembre 2026, demande du pilote) : sous les tuiles du Gaulois, en bas de
 * la colonne de gauche, à la hauteur des tuiles où l'on joue.
 */
export function AppelDuHall({ parties, onSelect }: { parties: readonly PartieDuJeu[]; onSelect: (id: string) => void }) {
  if (parties.length === 0) return null;
  return (
    <nav class="jeu-hall-appel" aria-label="L'appel du clan" data-testid="hall-appel">
      {parties.map((p) => (
        <Tuile key={p.id} p={p} onSelect={onSelect} />
      ))}
    </nav>
  );
}

/**
 * Le retour au hall, dans la barre du jeu (`#jeu-vers-hall` de BarreDuJeu.astro), à côté du logo : sur tous les écrans sauf
 * « Ma carte ». La barre reste en haut de l'écran : le bouton se voit même au bas d'une longue partie (la boutique).
 */
export function VersLeHall({ visible, onSelect }: { visible: boolean; onSelect: () => void }) {
  const place = typeof document !== "undefined" ? document.getElementById("jeu-vers-hall") : null;
  if (!place || !visible) return null;
  return createPortal(
    <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 jeu-vers-hall-btn" onClick={onSelect} title="Ma carte" data-testid="jeu-vers-hall">
      <PetiteIcone nom="hall" />
      <Px t="Ma carte" couleur="creme" relief="cerne" muet classe="jeu-vers-hall-mot" />
      <span class="sr-only">Retour à Ma carte</span>
    </button>,
    place,
  );
}
