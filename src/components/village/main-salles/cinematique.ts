/* Les cinématiques « Encre et éclats » dans les salles en direct de « La main de Gaulois » (30 novembre 2026, à la demande
   du pilote : « super fait moi ça stp »). Les mêmes plans que contre la machine (`LaPartie.tsx`), joués par les vrais
   Gaulois des deux membres : le tien peint de guède, celui d'en face tel que le serveur l'envoie déjà (`adversaire` du
   match, le Gaulois que tous les membres voient), nommé comme l'écran le nomme, sinon « L'ADVERSAIRE » (un nom qui ne
   s'écrit pas en pixels, un compte effacé) ; « LA MACHINE » pendant un essai.

   Quand et quoi : `src/lib/village/cinematique-des-salles.ts` (testé). Le temps : tant que le match dure, chaque plan doit
   tenir entier avant les 30 secondes de pose, sinon il saute, et il est coupé juste avant de toute façon (`useCinematique`).
   Les chiffres : les cartes posées, la combinaison, le score et les territoires du rapport de la manche (le score, comme
   l'écran le montre, à la place du multiplicateur que la partie contre la machine annonce). */
import { useEffect, useRef } from "preact/hooks";
import type { Tenue } from "../../../lib/gaulois";
import { emplacementDeLObjet, nomDuFilm } from "../../../lib/village/cinematique-du-duel";
import { matchSuivi, suiteDesSalles, type PlanDesSalles, type SuiviDuMatch } from "../../../lib/village/cinematique-des-salles";
import type { EtatDesSallesDeLaMain, MatchDeLaMain } from "../../../lib/village/contrat-main-salles";
import { NOMS_DES_COMBINAISONS } from "../../../lib/village/ecran-main";
import { TENUE_DE_LA_MACHINE } from "../main/CartesDeLaMain";
import { gauloisDuFilm, type DonneesDuFilm } from "../main/cine";
import { useCinematique } from "../main/cine/lecteur";

type Acteurs = Pick<DonneesDuFilm, "toi" | "lui" | "nomLui">;
const RIEN_DE_PLUS: Omit<DonneesDuFilm, keyof Acteurs> = { cartes: [], combinaison: "", fois: "", attaquant: 0, jauges: { toi: [1, 1], lui: [1, 1] } };

/** Ce que chaque plan ajoute au film : les cartes et le score de ta combinaison, qui frappe et les jauges du coup. */
function enPlus(p: PlanDesSalles): Partial<DonneesDuFilm> {
  if (p.plan === "combinaison") {
    const cartes = p.cartes.flatMap((id) => {
      const emp = emplacementDeLObjet(id);
      return emp ? [{ emp, id }] : [];
    });
    return { cartes, combinaison: (NOMS_DES_COMBINAISONS[p.combinaison] ?? "").toUpperCase(), fois: `SCORE ${p.score}` };
  }
  if (p.plan === "coup") return { attaquant: p.attaquant, jauges: p.jauges };
  return {};
}

/** Suit le match de l'écran des salles, relecture après relecture, et joue ses plans. */
export function useCinematiqueDesSalles(e: EtatDesSallesDeLaMain | null, tenue: Tenue, ecart: number): void {
  const lecteur = useCinematique();
  const suivi = useRef<SuiviDuMatch | null>(null);
  const jeton = useRef(0);
  const acteurs = useRef<{ match: number; a: Acteurs } | null>(null);

  useEffect(() => {
    if (!e) return;
    const s = suivi.current;
    const m = matchSuivi(e, s);
    if (!m) return;
    const suite = suiteDesSalles(s, m);
    suivi.current = suite.suivi;
    if (!suite.plans.length) return;
    const j = ++jeton.current;
    // L'heure de l'appareil où les 30 secondes de pose commencent (le serveur a son heure : `ecart`).
    const avant = suite.avant === null ? undefined : Date.parse(suite.avant) - ecart;
    void (async () => {
      for (const p of suite.plans) {
        if (jeton.current !== j) return;
        await lecteur.jouer(p.plan, film(m, enPlus(p)), avant);
      }
    })();
  }, [e]);

  /** Le film d'un plan : les deux Gaulois et le nom d'en face, préparés une fois par match, et ce que le plan ajoute. */
  function film(m: MatchDeLaMain, plus: Partial<DonneesDuFilm>): () => DonneesDuFilm {
    return () => {
      if (acteurs.current?.match !== m.match)
        acteurs.current = {
          match: m.match,
          a: {
            toi: gauloisDuFilm(tenue, true),
            lui: gauloisDuFilm(m.adversaire?.tenue ?? TENUE_DE_LA_MACHINE),
            // La machine d'un essai ; un compte effacé : « L'ADVERSAIRE ».
            nomLui: m.essai ? "LA MACHINE" : nomDuFilm(m.adversaire?.nom, "L'ADVERSAIRE"),
          },
        };
      return { ...acteurs.current.a, ...RIEN_DE_PLUS, ...plus };
    };
  }
}
