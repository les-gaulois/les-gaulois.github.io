import type { ComponentChildren } from "preact";
import { Px } from "../../jeu/Pixels";
import type { LeClan } from "./donnees";

/**
 * Les pièces des trois parties du clan (28 novembre 2026), faites du kit du jeu : un panneau clair sous son ruban, comme la
 * loterie et « Mes chiffres », des boutons d'or (l'action) et bleus (le reste), une barre. Le texte long (une question, une
 * idée) reste en lettres du site : il doit se lire, se sélectionner et passer au lecteur d'écran tel quel.
 */
export function Panneau({ id, titre, bleu = false, testid, classe = "", children }: { id: string; titre: string; bleu?: boolean; testid?: string; classe?: string; children: ComponentChildren }) {
  return (
    <section class={`clan-panneau jeu-panneau jeu-n9 ${classe}`} aria-labelledby={`${id}-titre`} data-testid={testid}>
      <h3 id={`${id}-titre`} class="clan-ruban">
        <span class={`jeu-ruban ${bleu ? "jeu-ruban-bleu" : ""} jeu-n9`}>
          <Px t={titre} couleur="creme" relief="ombre" />
        </span>
      </h3>
      {children}
    </section>
  );
}

/**
 * Un bouton : d'or (le bouton du kit) pour l'action de l'écran ; pour le reste, une case claire écrite en gris foncé,
 * comme le panneau « Mes chiffres » (demande du pilote, 28 novembre 2026 : plus de cases bleues dans les écrans du clan).
 * `dit` : son sens entier pour un lecteur d'écran.
 */
export function Bouton({
  mot,
  dit,
  or = false,
  type = "button",
  disabled = false,
  pressed,
  onClick,
  testid,
  classe = "",
}: {
  mot: string;
  dit?: string;
  or?: boolean;
  type?: "button" | "submit";
  disabled?: boolean;
  pressed?: boolean;
  onClick?: () => void;
  testid?: string;
  classe?: string;
}) {
  return (
    <button type={type} class={`jeu-btn ${or ? "" : "jeu-btn-clair"} jeu-n9 clan-btn ${classe}`} disabled={disabled} aria-pressed={pressed} onClick={onClick} data-testid={testid}>
      <Px t={mot} couleur={or || pressed ? "encre" : "gris"} dit={dit} />
    </button>
  );
}

/** Une barre du kit : le tube, le plein à sa part, le chiffre en crème. Décorative : le chiffre est dit à côté. */
export function Barre({ part, texte, teinte = "or" }: { part: number; texte: string; teinte?: "or" | "bleu" | "vert" | "violet" }) {
  return (
    <div class="jeu-tube jeu-n9 clan-barre" aria-hidden="true">
      <div class={`jeu-plein jeu-n9 jeu-plein-${teinte} ${part <= 0 ? "jeu-plein-vide" : ""}`} style={`--part:${Math.max(0, Math.min(1, part))}`} />
      {texte && <Px t={texte} couleur="creme" relief="cerne" taille="petite" muet />}
    </div>
  );
}

/** Ce que la dernière action de cette clé a fait, ou son refus, sous le bouton ; annoncé aux lecteurs d'écran. */
export function Retour({ clan, cles }: { clan: Pick<LeClan, "dit">; cles: readonly string[] }) {
  const d = clan.dit && cles.some((c) => clan.dit?.cle.startsWith(c)) ? clan.dit : null;
  return (
    <p class={`clan-retour ${d?.probleme ? "clan-retour-probleme" : ""}`} role="status" aria-live="polite">
      {d?.texte ?? ""}
    </p>
  );
}

/** « Pas de données » : la lecture a échoué ou le serveur refuse. Jamais un zéro. */
export function SansDonnees({ quoi }: { quoi: string }) {
  return <p class="clan-note">{quoi} ne répond pas pour l'instant. Réessayez dans un moment.</p>;
}
