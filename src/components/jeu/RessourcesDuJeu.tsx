import { createPortal } from "preact/compat";
import { useEffect, useRef, useState } from "preact/hooks";
import { SOLDE_ANNONCE } from "../../lib/compte/api";
import { motionAllowed } from "../../lib/fx/motion";
import type { MonSentier } from "../../lib/village/contrat";
import { motStatere } from "../../lib/village/ecran-boutique";
import { motPas, palierAtteint, versLeSuivant } from "../../lib/village/sentier";
import { nombreEcrit } from "../../lib/jeu/ecriture";
import { Piece } from "../village/BoutiquePixels";
import { Icone, Px, PxChiffres } from "./Pixels";

/**
 * Les ressources du joueur, dans la barre du jeu (BarreDuJeu.astro, `#jeu-ressources`) : son palier du pass et ses XP vers le
 * suivant (un clic y mène), et sa bourse de statères. Elles remplacent le bandeau du joueur d'avant (BandeauDuJoueur.tsx,
 * 17 novembre 2026), avec les mêmes règles : le palier vient de `sentier.ts`, la bourse est le dernier solde que le serveur
 * a donné (`SOLDE_ANNONCE`). Un solde nul ou inconnu ne s'écrit pas : le serveur rend aussi zéro pour une bourse pas encore
 * comptée. Rien n'est calculé de neuf.
 *
 * Un gain du casino arrive avec `roule` (28 novembre 2026) : le solde est aussitôt le nouveau pour les lecteurs d'écran, et le
 * chiffre écrit monte de l'ancien au nouveau à l'arrivée des statères qui volent de la plaque. Sans mouvement, il saute.
 */
export function RessourcesDuJeu({ sentier, versLePass }: { sentier: MonSentier | null; versLePass: () => void }) {
  const [solde, setSolde] = useState<number | null>(sentier?.solde ?? null);
  // Le chiffre écrit : le solde, sauf pendant qu'il monte vers lui.
  const [montre, setMontre] = useState<number | null>(solde);
  const vu = useRef<number | null>(solde);
  const roule = useRef<{ attente?: ReturnType<typeof setTimeout>; image?: number }>({});
  const soldeDuSentier = sentier?.solde ?? null;
  const arreter = (): void => {
    if (roule.current.attente) clearTimeout(roule.current.attente);
    if (roule.current.image) cancelAnimationFrame(roule.current.image);
    roule.current = {};
  };
  const montrer = (n: number): void => {
    vu.current = n;
    setMontre(n);
  };
  useEffect(() => {
    if (soldeDuSentier === null) return;
    arreter();
    setSolde(soldeDuSentier);
    montrer(soldeDuSentier);
  }, [soldeDuSentier]);
  useEffect(() => {
    const annonce = (e: Event): void => {
      const d = (e as CustomEvent<{ solde?: number; roule?: { attente: number; duree: number } }>).detail;
      const s = d?.solde;
      if (typeof s !== "number") return;
      arreter();
      setSolde(s);
      const depuis = vu.current;
      const r = d.roule;
      if (!r || depuis === null || s <= depuis || !motionAllowed()) return montrer(s);
      roule.current.attente = setTimeout(() => {
        const t0 = performance.now();
        let dernier = -1e9;
        const pas = (t: number): void => {
          const k = Math.min(1, Math.max(0, (t - t0) / Math.max(1, r.duree)));
          // Une image tous les 45 millisecondes au plus : le chiffre monte sans repeindre la barre à chaque image.
          if (k === 1 || t - dernier >= 45) {
            dernier = t;
            montrer(k === 1 ? s : Math.round(depuis + (s - depuis) * (1 - (1 - k) ** 2)));
          }
          if (k < 1) roule.current.image = requestAnimationFrame(pas);
          else roule.current = {};
        };
        roule.current.image = requestAnimationFrame(pas);
      }, r.attente);
    };
    window.addEventListener(SOLDE_ANNONCE, annonce);
    return () => {
      window.removeEventListener(SOLDE_ANNONCE, annonce);
      arreter();
    };
  }, []);

  const place = typeof document !== "undefined" ? document.getElementById("jeu-ressources") : null;
  if (!place) return null;
  const saison = sentier?.saison ?? null;
  const atteint = sentier && saison ? palierAtteint(sentier.pas, saison) : null;
  const suivant = sentier && saison ? versLeSuivant(sentier.pas, saison) : null;

  return createPortal(
    <>
      {sentier && saison && atteint !== null && (
        <button type="button" class="jeu-capsule-lien" onClick={versLePass} data-testid="jeu-pass">
          <span class="sr-only">
            Le pass : palier {atteint} sur {saison.paliers}
            {suivant ? `, ${motPas(suivant.fait)} sur ${suivant.cible} avant le palier ${suivant.palier}` : ", dernier palier atteint"}
          </span>
          <Px t={`Palier ${atteint}`} couleur="doux" muet classe="jeu-capsule-palier" />
          <span class="jeu-capsule jeu-n9" aria-hidden="true">
            <Icone nom="xp" />
            <span class="jeu-plein jeu-n9 jeu-plein-bleu" style={`--part:${suivant ? suivant.fait / Math.max(1, suivant.cible) : 1}`} />
            <Px t={suivant ? `${suivant.fait}/${suivant.cible}` : `${saison.paliers}/${saison.paliers}`} couleur="creme" relief="cerne" muet />
          </span>
        </button>
      )}
      {solde !== null && solde > 0 && (
        <span class="jeu-capsule jeu-capsule-bourse jeu-n9" data-testid="jeu-bourse">
          <span class="jeu-capsule-image" aria-hidden="true">
            <Piece taille={24} echelle={2} />
          </span>
          <PxChiffres t={nombreEcrit(montre ?? solde)} couleur="creme" relief="cerne" />
          <span class="sr-only">
            {nombreEcrit(solde)} {motStatere(solde)}
          </span>
        </span>
      )}
    </>,
    place,
  );
}
