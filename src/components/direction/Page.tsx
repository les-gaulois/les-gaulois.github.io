import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { useCadre, Volet } from "./cadre";
import { B, Ic } from "./kit";
import { PAGES, type PageId } from "./pages";

/** Ce que toute page montre : son icône, son nom, ses boutons, et son aide. */
export default function Page({ id, outils, aide, piedDAide, children }: { id: PageId; outils?: ComponentChildren; aide: readonly string[]; piedDAide?: (fermer: () => void) => ComponentChildren; children: ComponentChildren }) {
  const [aidee, setAidee] = useState(false);
  const { nom, icone } = PAGES[id];
  const fermer = () => setAidee(false);
  return (
    <>
      <div class="d-tete">
        <Ic n={icone} />
        <h1 tabIndex={-1}>{nom}</h1>
        <div class="d-outils">
          {outils}
          <B data-aide onClick={() => setAidee(true)}>
            Aide
          </B>
        </div>
      </div>
      <div class="d-pile d-entre">{children}</div>
      {aidee && (
        <Volet titre={`Aide : ${nom.toLowerCase()}`} onFermer={fermer} pied={piedDAide?.(fermer)}>
          {aide.map((t) => (
            <p key={t}>{t}</p>
          ))}
        </Volet>
      )}
    </>
  );
}

/** Une lecture qui a échoué : pourquoi, et de quoi recommencer. */
export function Panne({ e, relire, garde = false }: { e: string | null; relire: () => unknown; garde?: boolean }) {
  if (!e) return null;
  return (
    <section class="d-bloc d-panne" role="alert">
      <span class="d-rond d-bad">
        <Ic n="reprise" />
      </span>
      <div>
        <h2 class="d-petit-titre">{garde ? "Pas de nouvelles du serveur" : "Cette page n'a pas pu être lue"}</h2>
        <p class="d-doux">{e}</p>
      </div>
      <B onClick={() => void relire()}>Réessayer</B>
    </section>
  );
}
export const Attente = () => (
  <p class="d-bloc d-doux" role="status">
    Un instant…
  </p>
);

/** Une page qui attend une lecture : l'attente, la panne, ou ce qu'elle a lu (avec la panne au-dessus si la dernière relecture a échoué). */
export function Lue<X>({ lu, children }: { lu: { d: X | undefined; e: string | null; relire: () => unknown }; children: (d: X) => ComponentChildren }) {
  return (
    <>
      <Panne e={lu.e} relire={lu.relire} garde={lu.d !== undefined} />
      {lu.d !== undefined ? children(lu.d) : !lu.e && <Attente />}
    </>
  );
}
export { useCadre };
