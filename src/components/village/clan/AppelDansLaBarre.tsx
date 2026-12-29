import { createPortal } from "preact/compat";
import { useEffect, useState } from "preact/hooks";
import { remainingMinutes, sortCalls } from "../../../lib/compte/qg-salons";
import { joinUrl } from "../../../lib/compte/salons";
import { start, subscribe, type AppelsState } from "../../compte/appels";
import { Etiquette, PetiteIcone, Px } from "../../jeu/Pixels";
import { Buste, Nom, tenueDe, type GauloisDuClan } from "./gaulois";

/**
 * L'appel du clan dans la barre du jeu (28 novembre 2026, « met en avant le call ») : sur tous les écrans de « Mon
 * Gaulois », au milieu de la barre (`#jeu-appel` de BarreDuJeu.astro). Un Gaulois attend en vocal : son Gaulois et
 * « Rejoindre », d'un clic vers son vocal ; plusieurs : leur nombre, qui ouvre « Ensemble ». Son propre appel : les minutes
 * qui restent. Personne : rien (29 novembre 2026, « il y a déjà le gros bouton rouge appel » : la tuile « Appel » du hall).
 * Le même relevé que le pop-up des appels (`appels.ts`), toutes les 20 secondes ; le site ne lit rien chez OpenFront.
 */
export default function AppelDansLaBarre({ gaulois, ouvrir }: { gaulois: GauloisDuClan; ouvrir: () => void }) {
  const [appels, setAppels] = useState<AppelsState | null>(null);
  const [, setTic] = useState(0);
  useEffect(() => {
    const fin = subscribe(setAppels);
    start();
    const minutes = window.setInterval(() => setTic((n) => n + 1), 30_000);
    return () => {
      fin();
      window.clearInterval(minutes);
    };
  }, []);
  const place = typeof document !== "undefined" ? document.getElementById("jeu-appel") : null;
  if (!place || !appels?.data) return null;
  const liste = sortCalls(appels.data.calls);
  const autres = liste.filter((a) => !a.mine);
  const mien = liste.find((a) => a.mine) ?? null;
  const maintenant = Date.now() + appels.offset;

  let contenu;
  if (autres.length === 1) {
    const a = autres[0]!;
    contenu = (
      <a class="jeu-btn jeu-n9 clan-barre-appel clan-barre-appel-or" href={joinUrl(a)} target="_blank" rel="noopener" title={`Rejoindre ${a.name}`} data-testid="barre-appel-rejoindre">
        <Buste tenue={tenueDe(gaulois, a.name)} echelle={1} classe="clan-buste-tete" />
        <Px t="Rejoindre" couleur="encre" muet classe="clan-barre-mot" />
        <Nom nom={a.name} couleur="encre" auPlus={60} classe="clan-barre-suite" />
        <span class="sr-only">
          {a.vocal ? `${a.name} attend en vocal (${a.vocal.nom}) : le rejoindre (Discord, nouvel onglet)` : `${a.name} attend dans un salon : rejoindre sa partie (nouvel onglet)`}
        </span>
      </a>
    );
  } else if (autres.length > 1) {
    contenu = (
      <button type="button" class="jeu-btn jeu-n9 clan-barre-appel clan-barre-appel-or" onClick={ouvrir} title={`${autres.length} Gaulois attendent`} data-testid="barre-appel-plusieurs">
        <span class="clan-barre-bustes">
          {autres.slice(0, 3).map((a) => (
            <Buste key={a.id} tenue={tenueDe(gaulois, a.name)} echelle={1} classe="clan-buste-tete" />
          ))}
        </span>
        <Px t={`${autres.length} t'attendent`} couleur="encre" muet classe="clan-barre-suite" />
        <Etiquette t={String(autres.length)} classe="clan-barre-nombre" />
        <span class="sr-only">{autres.length} Gaulois attendent : les voir</span>
      </button>
    );
  } else if (mien) {
    const reste = remainingMinutes(mien.expiresAt, maintenant);
    contenu = (
      <button type="button" class="jeu-btn jeu-btn-bleu jeu-n9 clan-barre-appel" onClick={ouvrir} title={reste === null ? "Votre appel" : `Votre appel, encore ${reste} min`} data-testid="barre-appel-mien">
        <PetiteIcone nom="cor" />
        <Px t="Ton appel" couleur="creme" relief="cerne" muet classe="clan-barre-suite" />
        {reste !== null && <Px t={`${reste} min`} couleur="creme" relief="cerne" muet classe="clan-barre-mot" />}
        <span class="sr-only">Votre appel est en cours{reste === null ? "" : `, encore ${reste} minutes`} : le gérer</span>
      </button>
    );
  } else {
    return null;
  }
  return createPortal(contenu, place);
}
