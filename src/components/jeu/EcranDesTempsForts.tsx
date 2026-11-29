import { useEffect, useState } from "preact/hooks";
import { orEnMots, type TempsFort } from "../../lib/rejeu/temps-forts";
import LecteurDuTempsFort from "./LecteurDuTempsFort";

/**
 * L'écran « Temps forts » du hall de « Mon Gaulois » (29 novembre 2026, maquette validée par le pilote : « un petit écran
 * replay qui montre les meilleurs passages », « en forme de rectangle mais dans l'autre sens, tout à droite », « aucun bouton,
 * juste un joli écran sobre du replay qui change de scène et montre les exploits des Gaulois déterminés par les données »,
 * « dans le style du replay avec les petits personnages gaulois »). Le vrai replay d'OpenFront, celui de « Revoir une
 * partie », passé au moment d'une élimination faite par un Gaulois dans une victoire du clan ; dessus, qui élimine qui et l'or
 * pris, lus dans le journal « Entre Gaulois » de la partie (src/lib/rejeu/temps-forts.ts), dans la bulle des messages du jeu,
 * avec le Gaulois du membre. Les scènes s'enchaînent seules ; la pause de l'en-tête et « moins d'animations » arrêtent l'image.
 * Les temps forts sont écrits dans la page au build ; sans aucun, l'écran ne paraît pas.
 */

const jourDe = (iso: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(iso));

/** Le replay ne se charge qu'une fois le hall posé : il pèse plusieurs mégaoctets. */
const DEPART_MS = 1500;

/**
 * En pause quand le visiteur a mis la pause de l'en-tête ou demande moins d'animations (suivis en cours de visite), et quand
 * l'onglet est caché : rien ne tourne pour personne.
 */
function useCalme(): boolean {
  const moins = matchMedia("(prefers-reduced-motion: reduce)");
  const lire = () => document.documentElement.classList.contains("fx-off") || moins.matches || document.hidden;
  const [calme, setCalme] = useState(lire);
  useEffect(() => {
    const relire = () => setCalme(lire());
    const o = new MutationObserver(relire);
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    moins.addEventListener("change", relire);
    document.addEventListener("visibilitychange", relire);
    return () => {
      o.disconnect();
      moins.removeEventListener("change", relire);
      document.removeEventListener("visibilitychange", relire);
    };
  }, []);
  return calme;
}

/** Le petit Gaulois de l'exploit, en pied, case pour case à sa taille ; sans dessin, son initiale, comme dans le journal. */
function Personnage({ t }: { t: TempsFort }) {
  if (t.portrait) return <img class="jeu-replay-perso" src={t.portrait.image} width={t.portrait.largeur} height={t.portrait.hauteur} alt="" />;
  return (
    <span class="jeu-replay-perso jeu-replay-perso-sans" aria-hidden="true">
      {[...t.de][0]!.toLocaleUpperCase("fr")}
    </span>
  );
}

export default function EcranDesTempsForts({ temps }: { temps: readonly TempsFort[] }) {
  const calme = useCalme();
  // `k` compte les scènes depuis l'ouverture du hall : la scène `k` se joue, la `k + 1` se charge dessous.
  const [k, setK] = useState(0);
  const [pretes, setPretes] = useState<ReadonlySet<number>>(new Set());
  const [demarre, setDemarre] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setDemarre(true), DEPART_MS);
    return () => window.clearTimeout(id);
  }, []);
  if (temps.length === 0) return null;
  const t = temps[k % temps.length]!;
  const scenes = temps.length > 1 ? [k, k + 1] : [k];
  return (
    <section class="jeu-replay" aria-label="Temps forts des victoires du clan" data-testid="hall-replay">
      <div class="jeu-replay-ecran jeu-ecran-cadre jeu-n9">
        <div class="jeu-replay-vue">
          {demarre &&
            scenes.map((i) => (
              <LecteurDuTempsFort
                key={i}
                t={temps[i % temps.length]!}
                actif={i === k}
                enLecture={!calme}
                onPret={() => setPretes((s) => new Set([...s].filter((x) => x >= k)).add(i))}
                onFin={() => setK((x) => (x === i ? x + 1 : x))}
              />
            ))}
          {!pretes.has(k) && <p class="jeu-replay-attente">Le replay se charge…</p>}
          {/* Dans le style des messages du replay : la bulle sombre à liseré vert des bons coups du jeu, et le Gaulois de
              l'exploit debout à côté. */}
          <div class="jeu-replay-legende" key={`l-${k}`}>
            <Personnage t={t} />
            {/* Pas d'annonce automatique : la légende change seule, toutes les vingt secondes. */}
            <p class="jeu-replay-texte">
              <span class="jeu-replay-qui">
                <b>{t.de}</b> élimine <b class="jeu-replay-vaincu">{t.a}</b>
              </span>
              <span class="jeu-replay-or">{orEnMots(t.or)} pris</span>
              <span class="jeu-replay-partie">
                {t.carte}, victoire du {jourDe(t.debut)}
              </span>
            </p>
          </div>
        </div>
      </div>
      {/* Le bandeau du lecteur est caché en écran : sa mention est ici, comme sur « Revoir une partie ». Des liens de texte
          sous l'écran, pas des boutons dedans. */}
      <p class="jeu-replay-licence" data-testid="hall-replay-licence">
        Replay d'
        <a href="https://github.com/openfrontio/OpenFrontIO" rel="noopener">
          OpenFront
        </a>{" "}
        (AGPL-3.0) modifié par le clan, non officiel, avec ses cartes et ses images : © OpenFront and Contributors,{" "}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" rel="noopener">
          CC BY-SA 4.0
        </a>{" "}
        (
        <a href={`${new URL(t.jeu).origin}/jeu/LISEZ-MOI.txt`} rel="noopener">
          notice
        </a>
        ).
      </p>
    </section>
  );
}
