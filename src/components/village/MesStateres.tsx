import { useEffect, useMemo, useState } from "preact/hooks";
import { ServerError, call } from "../../lib/compte/api";
import { nombreEcrit } from "../../lib/jeu/ecriture";
import { motStatere } from "../../lib/village/ecran-boutique";
import { filtrerLeReleve, lireReleve, totauxParFamille, type FiltreDuReleve, type Releve } from "../../lib/village/releve-stateres";
import { Loading, Problem, messageOf } from "../compte/common";
import { Px } from "../jeu/Pixels";
import { Piece } from "./BoutiquePixels";
import { Barre, Bouton, Panneau } from "./clan/kit";

/**
 * « Mes statères » (idée n° 9 du conseil, maquette du 20 décembre 2026) : le relevé de sa bourse, ouvert d'un clic sur la
 * bourse de la barre du jeu. En haut, le solde et ce qui est entré et sorti sur la période ; puis où partent ses statères,
 * famille par famille ; enfin le jour par jour. Lu au serveur (`get_releve_stateres`), à son seul titulaire : personne d'autre ne
 * le voit, et rien n'y est comparé aux autres.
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

export default function MesStateres({ actif }: { actif: boolean }) {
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

  const releve = lecture.kind === "pret" ? lecture.releve : null;
  const familles = useMemo(() => (releve ? totauxParFamille(releve) : []), [releve]);
  const montres = useMemo(() => (releve ? filtrerLeReleve(releve.jours, filtre) : []), [releve, filtre]);
  const plusGrosse = Math.max(1, ...familles.map((f) => Math.max(f.depense, f.gagne)));
  const periode = PERIODES.find((p) => p.jours === jours)?.mot ?? `${jours} jours`;

  return (
    <div class="clan-jeu releve-jeu" data-testid="releve">
      <Panneau id="releve-tete" titre="Mes statères" classe="clan-large releve-tete">
        {lecture.kind === "lecture" && <Loading label="Lecture de vos statères…" />}
        {lecture.kind === "erreur" && <Problem message={lecture.message} onRetry={lecture.reessayer ? () => void lire(jours) : undefined} />}
        {releve && (
          <>
            <div class="releve-solde" data-testid="releve-solde">
              <Piece taille={24} echelle={3} />
              <Px t={nombreEcrit(releve.solde)} couleur="or" relief="ombre" />
              <span class="sr-only">
                Solde : {nombreEcrit(releve.solde)} {motStatere(releve.solde)}
              </span>
            </div>
            <dl class="releve-bilan">
              <div class="releve-case releve-case-gain">
                <dt>Entrés en {periode}</dt>
                <dd>{releve.gagne > 0 ? signe(releve.gagne) : "0"}</dd>
              </div>
              <div class="releve-case releve-case-depense">
                <dt>Sortis en {periode}</dt>
                <dd>{releve.depense > 0 ? signe(-releve.depense) : "0"}</dd>
              </div>
            </dl>
          </>
        )}
        <div class="releve-choix" role="group" aria-label="Période">
          {PERIODES.map((p) => (
            <Bouton key={p.jours} mot={p.mot} pressed={jours === p.jours} or={jours === p.jours} onClick={() => setJours(p.jours)} testid={`releve-periode-${p.jours}`} />
          ))}
        </div>
      </Panneau>

      {releve && familles.length > 0 && (
        <Panneau id="releve-familles" titre="Où vont mes statères" bleu classe="releve-familles">
          <ul class="releve-liste-familles">
            {familles.map((f) => (
              <li key={f.famille} class="releve-famille" data-testid={`releve-famille-${f.famille}`}>
                <span class="releve-famille-nom">{f.mot}</span>
                {f.depense > 0 ? <Barre part={f.depense / plusGrosse} texte={nombreEcrit(f.depense)} teinte="violet" /> : <span />}
                <span class="releve-famille-gain">{f.gagne > 0 ? signe(f.gagne) : ""}</span>
                <span class="sr-only">
                  {f.depense > 0 ? `${nombreEcrit(f.depense)} dépensés` : ""} {f.gagne > 0 ? `${nombreEcrit(f.gagne)} gagnés` : ""}
                </span>
              </li>
            ))}
          </ul>
        </Panneau>
      )}

      {releve && (
        <Panneau id="releve-jours" titre="Jour par jour" classe="releve-jours">
          <div class="releve-choix" role="group" aria-label="Montrer">
            {FILTRES.map((f) => (
              <Bouton key={f.id} mot={f.mot} pressed={filtre === f.id} or={filtre === f.id} onClick={() => setFiltre(f.id)} testid={`releve-filtre-${f.id}`} />
            ))}
          </div>
          {montres.length === 0 ? (
            <p class="clan-note">Rien sur ces {periode}.</p>
          ) : (
            montres.map((j) => {
              const net = j.lignes.reduce((s, l) => s + l.montant, 0);
              return (
                <section key={j.jour} class="releve-jour" aria-label={jourEnMots(j.jour)}>
                  <h4 class="releve-jour-titre">
                    <span>{jourEnMots(j.jour)}</span>
                    <span class={net >= 0 ? "releve-plus" : "releve-moins"}>{signe(net)}</span>
                  </h4>
                  <ul class="releve-lignes">
                    {j.lignes.map((l) => (
                      <li key={l.nature} class="releve-ligne">
                        <span>
                          {l.mot}
                          {l.n > 1 && <span class="releve-fois"> × {l.n}</span>}
                        </span>
                        <span class={l.montant > 0 ? "releve-plus" : "releve-moins"}>{signe(l.montant)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </Panneau>
      )}
    </div>
  );
}
