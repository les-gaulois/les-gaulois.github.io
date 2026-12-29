import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ServerError, call } from "../../lib/compte/api";
import type { Tenue } from "../../lib/gaulois";
import { nombreEcrit } from "../../lib/jeu/ecriture";
import { motStatere } from "../../lib/village/ecran-boutique";
import { filtrerLeReleve, lireReleve, totauxParFamille, type FiltreDuReleve, type Releve } from "../../lib/village/releve-stateres";
import { Loading, Problem, messageOf } from "../compte/common";
import { Px } from "../jeu/Pixels";
import { Piece } from "./BoutiquePixels";
import { Bouton } from "./clan/kit";
import { TresorEnScene } from "./TresorEnScene";

/**
 * « Mes statères » : le relevé de sa bourse, ouvert d'un clic sur la bourse de la barre du jeu. Depuis le 29 décembre 2026, une
 * grande scène comme les autres parties (demande du pilote) : la salle du trésor, son Gaulois devant son coffre, le solde
 * au-dessus ; à droite, où partent ses statères, famille par famille ; dessous, le jour par jour en cartes. Lu au serveur
 * (`get_releve_stateres`), à son seul titulaire : personne d'autre ne le voit, et rien n'y est comparé aux autres.
 */

const PERIODES = [
  { jours: 30, mot: "30 jours" },
  { jours: 90, mot: "90 jours" },
  { jours: 365, mot: "1 an" },
] as const;
const FILTRES: readonly { id: FiltreDuReleve; mot: string }[] = [
  { id: "tout", mot: "Tout" },
  { id: "depenses", mot: "Dépenses" },
  { id: "gains", mot: "Gains" },
];
const ILLISIBLE = "La réponse du serveur est illisible. Rechargez la page.";
const SANS_RETOUR = new Set(["not_validated", "suspended", "not_signed_in"]);

type Lecture = { kind: "lecture" } | { kind: "erreur"; message: string; reessayer: boolean } | { kind: "pret"; releve: Releve };

/** « Samedi 19 décembre » : le jour du serveur (déjà à l'heure de Paris), écrit en toutes lettres. */
function jourEnMots(jour: string): string {
  const mots = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${jour}T12:00:00Z`));
  return mots.charAt(0).toUpperCase() + mots.slice(1);
}

const signe = (n: number): string => (n === 0 ? "0" : `${n > 0 ? "+" : "−"} ${nombreEcrit(Math.abs(n))}`);

const ton = (n: number): string | undefined => (n > 0 ? "tr-plus" : n < 0 ? "tr-moins" : undefined);

/** Une barre de famille, à sa vraie part de la plus grosse, et son montant écrit. */
function Trait({ mot, n, part }: { mot: string; n: number; part: number }) {
  return (
    <span class="tr-mesure" data-sens={n > 0 ? "plus" : "moins"}>
      <span class="tr-barre" aria-hidden="true">
        <i style={`--part:${part}`} />
      </span>
      <span class={ton(n)}>
        {signe(n)}
        <span class="sr-only"> {mot}</span>
      </span>
    </span>
  );
}

export default function MesStateres({ actif, tenue }: { actif: boolean; tenue: Tenue | null }) {
  const [jours, setJours] = useState<number>(30);
  const [filtre, setFiltre] = useState<FiltreDuReleve>("tout");
  const [lecture, setLecture] = useState<Lecture>({ kind: "lecture" });

  const lire = async (n: number) => {
    setLecture({ kind: "lecture" });
    try {
      const releve = lireReleve(await call<unknown>("get_releve_stateres", { p_jours: n }));
      setLecture(releve ? { kind: "pret", releve } : { kind: "erreur", message: ILLISIBLE, reessayer: true });
    } catch (e) {
      setLecture({ kind: "erreur", message: messageOf(e), reessayer: !(e instanceof ServerError && SANS_RETOUR.has(e.code)) });
    }
  };
  useEffect(() => {
    if (actif) void lire(jours);
  }, [actif, jours]);

  // Pendant qu'une autre période se lit, la précédente reste à l'écran, sous son propre nom : la page ne saute pas.
  const dernier = useRef<Releve | null>(null);
  if (lecture.kind === "pret") dernier.current = lecture.releve;
  const releve = dernier.current;
  const familles = useMemo(() => (releve ? totauxParFamille(releve) : []), [releve]);
  const montres = useMemo(() => (releve ? filtrerLeReleve(releve.jours, filtre) : []), [releve, filtre]);
  const plusGrosse = Math.max(1, ...familles.map((f) => Math.max(f.depense, f.gagne)));
  const lus = releve?.joursLus ?? jours;
  const periode = PERIODES.find((p) => p.jours === lus)?.mot ?? `${lus} jours`;

  return (
    <div class="tr-jeu" data-testid="releve">
      <TresorEnScene
        tenue={tenue}
        releve={releve}
        panneau={
          <section class="tr-panneau" aria-labelledby="releve-familles" aria-busy={lecture.kind === "lecture"}>
            <h3 id="releve-familles" class="tr-titre">
              <Px t="Où ils vont" couleur="creme" relief="cerne" />
            </h3>
            {lecture.kind === "lecture" && !releve && <Loading label="Lecture de vos statères…" />}
            {lecture.kind === "erreur" && <Problem message={lecture.message} onRetry={lecture.reessayer ? () => void lire(jours) : undefined} />}
            {releve && familles.length === 0 && <p class="tr-rien">Rien en {periode}.</p>}
            <ul class="tr-familles">
              {familles.map((f) => (
                <li key={f.famille} data-testid={`releve-famille-${f.famille}`}>
                  <span class="tr-famille-nom">{f.mot}</span>
                  {f.gagne > 0 && <Trait mot="gagnés" n={f.gagne} part={f.gagne / plusGrosse} />}
                  {f.depense > 0 && <Trait mot="dépensés" n={-f.depense} part={f.depense / plusGrosse} />}
                </li>
              ))}
            </ul>
          </section>
        }
      >
        <div class="tr-dessus">
          {releve && (
            <>
              <p class="tr-solde" data-testid="releve-solde">
                <Piece taille={24} echelle={3} />
                <Px t={nombreEcrit(releve.solde)} couleur="creme" relief="cerne" muet />
                <span class="sr-only">
                  Solde : {nombreEcrit(releve.solde)} {motStatere(releve.solde)}
                </span>
              </p>
              <dl class="tr-bilan">
                <div>
                  <dt>Entrés en {periode}</dt>
                  <dd class="tr-plus">{signe(releve.gagne)}</dd>
                </div>
                <div>
                  <dt>Sortis en {periode}</dt>
                  <dd class="tr-moins">{signe(-releve.depense)}</dd>
                </div>
              </dl>
            </>
          )}
        </div>
        <div class="tr-choix tr-periodes" role="group" aria-label="Période">
          {PERIODES.map((p) => (
            <Bouton key={p.jours} mot={p.mot} pressed={jours === p.jours} or={jours === p.jours} onClick={() => setJours(p.jours)} testid={`releve-periode-${p.jours}`} />
          ))}
        </div>
      </TresorEnScene>

      {releve && (
        <section class="tr-carnet" aria-labelledby="releve-jours">
          <div class="tr-carnet-tete">
            <h3 id="releve-jours" class="tr-titre">
              <Px t="Jour par jour" couleur="creme" relief="cerne" />
            </h3>
            <div class="tr-choix" role="group" aria-label="Montrer">
              {FILTRES.map((f) => (
                <Bouton key={f.id} mot={f.mot} pressed={filtre === f.id} or={filtre === f.id} onClick={() => setFiltre(f.id)} testid={`releve-filtre-${f.id}`} />
              ))}
            </div>
          </div>
          {montres.length === 0 ? (
            <p class="tr-rien">Rien en {periode}.</p>
          ) : (
            <ol class="tr-jours">
              {montres.map((j) => {
                const net = j.lignes.reduce((s, l) => s + l.montant, 0);
                return (
                  <li key={j.jour} class="tr-jour" data-sens={net > 0 ? "plus" : net < 0 ? "moins" : undefined}>
                    <h4>
                      <span>{jourEnMots(j.jour)}</span>
                      <b class={ton(net)}>{signe(net)}</b>
                    </h4>
                    <ul>
                      {j.lignes.map((l) => (
                        <li key={l.nature}>
                          <span>
                            {l.mot}
                            {l.n > 1 && <small> × {l.n}</small>}
                          </span>
                          <span class={ton(l.montant)}>{signe(l.montant)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
