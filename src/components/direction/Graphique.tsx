/** Ce que le tableau de bord et « Le site » partagent : les portes d'une page, et les courbes qu'on allume ou éteint. */
import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { fmtInt } from "../../lib/format";
import { Choix, Courbes, Ic, Pli, Tableau, type Courbe, type Icone } from "./kit";

export function Portes<V extends string>({ nom, liste, actif, onChoix }: { nom: string; liste: readonly (readonly [V, string, Icone])[]; actif: V; onChoix: (v: V) => void }) {
  return (
    <div class="d-portes" role="group" aria-label={nom}>
      {liste.map(([v, t, i]) => (
        <button key={v} type="button" aria-pressed={v === actif} data-testid={`partie-${v}`} onClick={() => onChoix(v)}>
          <Ic n={i} />
          <span>{t}</span>
        </button>
      ))}
    </div>
  );
}

/** Gardé d'une page à l'autre : la même durée, les mêmes courbes éteintes. */
const eteintes = new Set<string>();
let duree = "14";

/** Dans un même graphique, toutes les courbes ont la même échelle : on éteint les grandes pour lire les petites. */
export function Melange({ cle, courbes, noms }: { cle: string; courbes: readonly Courbe[]; noms: readonly string[] }) {
  const [, redessiner] = useState(0);
  const durees = [["7", "7 jours"], ["14", "14 jours"], ["30", "30 jours"]].filter(([d]) => Number(d) <= noms.length) as [string, string][];
  const n = Math.min(Number(duree), noms.length);
  const jours = noms.slice(-n);
  const id = (k: Courbe) => `${cle}|${k.nom}`;
  const vues = courbes.map((k) => ({ ...k, valeurs: k.valeurs.slice(-n) }));
  const lues = vues.filter((k) => !eteintes.has(id(k)));
  if (noms.length === 0) return null;
  return (
    <section class="d-bloc d-pile">
      <div class="d-entete">
        <h2>Jour après jour</h2>
        {durees.length > 1 && (
          <Choix
            nom="Quelle durée"
            liste={durees}
            actif={String(n)}
            onChoix={(d) => {
              duree = d;
              redessiner((x) => x + 1);
            }}
          />
        )}
      </div>
      <div class="d-courbes" role="group" aria-label="Quelles courbes">
        {vues.map((k) => (
          <button
            key={k.nom}
            type="button"
            aria-pressed={!eteintes.has(id(k))}
            style={{ "--c": k.coul } as JSX.CSSProperties}
            onClick={() => {
              if (!eteintes.delete(id(k))) eteintes.add(id(k));
              redessiner((x) => x + 1);
            }}
          >
            <i />
            <span>{k.nom}</span>
            <b>{fmtInt(k.valeurs.reduce((a, b) => a + b, 0))}</b>
          </button>
        ))}
      </div>
      {lues.length > 0 ? (
        <>
          <Courbes grand courbes={lues} noms={jours} titre={`${lues.map((k) => k.nom).join(", ")}, par jour`} />
          <Pli titre="Le détail en tableau">
            <Tableau tetes={["Jour", ...lues.map((k) => k.nom)]} lignes={jours.map((j, i) => [j, ...lues.map((k) => k.valeurs[i] ?? 0)]).reverse()} />
          </Pli>
        </>
      ) : (
        <p>Allumez une courbe pour la voir.</p>
      )}
    </section>
  );
}
