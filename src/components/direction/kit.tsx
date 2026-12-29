/**
 * Les pièces de la Direction (maquette validée par le pilote le 29 décembre 2026) : icônes, Gaulois, boutons, champs, listes et
 * graphiques. Le dessin est dans `49-scene-direction.css`, classes `d-…`. Aucune pièce n'invente un nombre : elles montrent ce
 * qu'on leur donne. Une couleur n'est jamais seule, son mot est à côté.
 */
import type { ComponentChildren, JSX } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { basePath } from "../../lib/compte/api";
import { fmtInt } from "../../lib/format";
import { casesDuGaulois, GAULOIS_HAUTEUR, GAULOIS_LARGEUR, TENUE_DE_DEPART, type Tenue } from "../../lib/gaulois";
import { peindre } from "../../lib/village/peindre";

/** Les icônes : 48 cases de côté, huit par ligne, dans `public/direction/icones.png`, dessinées pour la Direction. */
export const ICONES = ["liste", "roles", "ensemble", "carte", "parchemin", "cor", "affiche", "soiree", "urne", "laurier", "coupe", "plume", "enveloppe", "image", "robot", "bulle", "casque", "graphique", "etiquette", "cadeau", "ecran", "oeil", "sante", "bourse", "pieces", "bottes", "flamme", "balance", "booster", "tunique", "loterie", "de", "forge", "epee", "drapeau", "panier", "crane", "loupe", "sablier", "porte", "boutique", "reprise", "demande", "blason", "niveau", "bouclier", "micro", "palette", "cloche", "sourdine", "silence", "r0", "r1", "r2", "r3", "r4"] as const;
export type Icone = (typeof ICONES)[number];

/** Les couleurs des graphiques, toujours dans cet ordre. Elles se distinguent aussi pour un daltonien. */
export const T = { bleu: "#3987e5", orange: "#d95926", vert: "#199e70", violet: "#9b6bff", rose: "#e0457b", gris: "#7f8bb0" } as const;
export const SUITE = Object.values(T);

/** « 1 vote », « 3 votes », « 2 animaux ». */
export const pl = (n: number, un: string, des = `${un}s`): string => `${fmtInt(n)} ${n > 1 ? des : un}`;
/** Des classes `d-…`, les fausses oubliées. */
export const c = (...noms: (string | false | null | undefined)[]): string => noms.filter(Boolean).map((n) => String(n).split(" ").map((x) => `d-${x}`).join(" ")).join(" ");
/** Une recherche ignore les majuscules et les accents. */
export const simple = (t: string): string => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
export const contient = (t: string, q: string): boolean => simple(t).includes(simple(q));
/** Un pseudo long s'écrit plus petit, pour tenir sur deux lignes. */
export const tailleNom = (n: string): string => (n.length > 16 ? "d-tres" : n.length > 10 ? "d-assez" : "");
export const tailleTitre = (t: string): string => (t.length > 60 ? "d-tres" : "");

export function Ic({ n, taille }: { n: Icone; taille?: number }) {
  const i = ICONES.indexOf(n);
  return <i class="d-ic" style={{ "--x": i % 8, "--y": Math.floor(i / 8), ...(taille ? { "--t": `${taille}px` } : {}) } as JSX.CSSProperties} aria-hidden="true" />;
}

/** Un Gaulois en pied, ou en buste ; `k` : la taille d'une case. Sans tenue connue, une silhouette grise. Décoratif. */
export function Gau({ tenue, k = 2, buste = false, gris = false }: { tenue: Tenue | null; k?: number; buste?: boolean; gris?: boolean }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const cases = useMemo(() => casesDuGaulois(tenue ?? TENUE_DE_DEPART), [tenue]);
  useEffect(() => peindre(toile.current, GAULOIS_LARGEUR, GAULOIS_HAUTEUR, cases), [cases]);
  return (
    <span class={c("g", (gris || !tenue) && "gris")} style={{ width: `${GAULOIS_LARGEUR * k}px`, height: `${(buste ? 34 : GAULOIS_HAUTEUR) * k}px` }} aria-hidden="true">
      <canvas ref={toile} width={GAULOIS_LARGEUR} height={GAULOIS_HAUTEUR} style={{ width: `${GAULOIS_LARGEUR * k}px`, height: `${GAULOIS_HAUTEUR * k}px`, marginTop: buste ? `${-5 * k}px` : 0 }} />
    </span>
  );
}

export type Ton = "ok" | "warn" | "bad" | "info" | "";
export const Eti = ({ ton, children }: { ton: Ton; children: ComponentChildren }) => <span class={c("eti", ton || "doux")}>{children}</span>;

type BoutonProps = Omit<JSX.IntrinsicElements["button"], "class" | "className" | "size"> & { sorte?: "r" | "x" | ""; petit?: boolean };
/** `r` : le bouton rouge, un seul par zone. `x` : ce qui retire ou efface, à part. */
export const B = ({ sorte = "", petit = false, ...reste }: BoutonProps) => <button type="button" {...reste} class={c("b", sorte, petit && "s")} />;

export function Choix<V extends string>({ nom, liste, actif, onChoix }: { nom: string; liste: readonly (readonly [V, string, number?])[]; actif: V; onChoix: (v: V) => void }) {
  return (
    <div class="d-choix" role="group" aria-label={nom}>
      {liste.map(([v, t, n]) => (
        <button key={v} type="button" aria-pressed={v === actif} onClick={() => onChoix(v)}>
          {t}
          {n !== undefined && <i>{fmtInt(n)}</i>}
        </button>
      ))}
    </div>
  );
}

type Saisie = { nom: string; aide?: ComponentChildren; erreur?: string | null | undefined };
const autour = (id: string, { nom, aide, erreur, compte, max }: Saisie & { compte: string; max: number | undefined }, champ: ComponentChildren) => (
  <div class="d-champ">
    <label for={id}>{nom}</label>
    {champ}
    {erreur && (
      <small class="d-err" id={`${id}-err`}>
        {erreur}
      </small>
    )}
    {aide && <small id={`aide-${id}`}>{aide}</small>}
    {max !== undefined && max >= 80 && compte.length > 0 && (
      <small class="d-reste" aria-hidden="true">
        {fmtInt(compte.length)} sur {fmtInt(max)}
      </small>
    )}
  </div>
);
/** Ce que le lecteur d'écran lit avec le champ : son erreur, puis son aide. */
const lies = (id: string, s: Saisie) => ({ "aria-invalid": s.erreur ? true : undefined, "aria-describedby": [s.erreur && `${id}-err`, s.aide && `aide-${id}`].filter(Boolean).join(" ") || undefined });

type ChampProps = Saisie & Omit<JSX.IntrinsicElements["input"], "nom" | "onInput" | "value" | "size"> & { value: string; onValeur: (v: string) => void };
export function Champ({ nom, aide, erreur, onValeur, id, ...reste }: ChampProps) {
  const auto = useId();
  const cle = typeof id === "string" ? id : `c${auto}`;
  const max = typeof reste.maxLength === "number" ? reste.maxLength : undefined;
  const s = { nom, aide, erreur, compte: String(reste.value), max };
  return autour(cle, s, <input {...reste} id={cle} {...lies(cle, s)} onInput={(e) => onValeur(e.currentTarget.value)} />);
}
type ZoneProps = Saisie & { value: string; onValeur: (v: string) => void; id?: string; maxLength?: number; placeholder?: string; rows?: number };
export function Zone({ nom, aide, erreur, onValeur, id, ...reste }: ZoneProps) {
  const auto = useId();
  const cle = id ?? `c${auto}`;
  const s = { nom, aide, erreur, compte: reste.value, max: reste.maxLength };
  return autour(cle, s, <textarea {...reste} id={cle} {...lies(cle, s)} onInput={(e) => onValeur(e.currentTarget.value)} />);
}
/** Plusieurs boutons ou cases sous un même nom. */
export const Lot = ({ nom, children }: { nom: string; children: ComponentChildren }) => (
  <div class="d-champ" role="group" aria-label={nom}>
    <span aria-hidden="true">{nom}</span>
    {children}
  </div>
);
export const Case = ({ value, onValeur, children }: { value: boolean; onValeur: (v: boolean) => void; children: ComponentChildren }) => (
  <label class="d-case">
    <input type="checkbox" checked={value} onInput={(e) => onValeur(e.currentTarget.checked)} />
    {children}
  </label>
);

/** Moins, le nombre, plus. `tape` : le nombre s'écrit aussi au clavier. */
export function Pas({ nom, value, onValeur, pas = 1, min = 0, max, tape = false }: { nom: string; value: number; onValeur: (n: number) => void; pas?: number; min?: number; max: number; tape?: boolean }) {
  return (
    <div class="d-pas" role="group" aria-label={nom}>
      <button type="button" aria-label={`${nom} : moins`} disabled={value <= min} onClick={() => onValeur(Math.max(min, value - pas))}>
        −
      </button>
      {tape ? (
        <input
          type="text"
          inputMode="numeric"
          aria-label={nom}
          value={fmtInt(value)}
          onInput={(e) => {
            const n = Number(e.currentTarget.value.replace(/\D/g, "").slice(0, 9));
            onValeur(Math.min(max, n));
          }}
          onBlur={() => value < min && onValeur(min)}
        />
      ) : (
        <b aria-live="polite">{fmtInt(value)}</b>
      )}
      <button type="button" aria-label={`${nom} : plus`} disabled={value >= max} onClick={() => onValeur(Math.min(max, value + pas))}>
        +
      </button>
    </div>
  );
}

export interface Chiffre {
  nom: string;
  valeur: number | string | null;
  sous?: string;
  ton?: Ton;
  icone?: Icone;
  onClick?: () => void;
  page?: string;
}
/** Des nombres en grand. Un nombre que le serveur ne donne pas s'écrit « — ». */
export const Chiffres = ({ liste }: { liste: readonly Chiffre[] }) => (
  <dl class="d-chif">
    {liste.map((x) => {
      const v = typeof x.valeur === "string" ? x.valeur : fmtInt(x.valeur);
      return (
        <div key={x.nom}>
          <dt>
            {x.icone && <Ic n={x.icone} />}
            <span>{x.nom}</span>
          </dt>
          <dd>
            {x.page ? (
              <a href={`#${x.page}`} onClick={x.onClick} aria-label={`${x.nom} : ${v}`}>
                {v}
              </a>
            ) : (
              v
            )}
            {x.sous && <small class={x.ton ? c(x.ton) : undefined}>{x.sous}</small>}
          </dd>
        </div>
      );
    })}
  </dl>
);

type Cellule = ComponentChildren;
export function Tableau({ tetes, lignes, vide = "Rien pour l'instant." }: { tetes: readonly string[]; lignes: readonly (readonly Cellule[])[]; vide?: string }) {
  if (lignes.length === 0) return <p class="d-doux">{vide}</p>;
  return (
    <div class="d-tab d-pliant">
      <table>
        <thead>
          <tr>{tetes.map((t) => (t ? <th key={t} scope="col">{t}</th> : <td key="vide" />))}</tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={i}>
              {l.map((x, j) => (
                <td key={j} data-l={tetes[j]}>
                  {typeof x === "number" ? fmtInt(x) : x}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Le détail replié, avec son titre. */
export const Pli = ({ titre, ouvert = false, children }: { titre: ComponentChildren; ouvert?: boolean; children: ComponentChildren }) => (
  <details class="d-fold" open={ouvert}>
    <summary>{titre}</summary>
    <div>{children}</div>
  </details>
);

export const Vide = ({ titre, texte, children }: { titre: string; texte?: string; children?: ComponentChildren }) => (
  <section class="d-bloc d-vide">
    <h2>{titre}</h2>
    {texte && <p class="d-doux">{texte}</p>}
    {children}
  </section>
);

/** Une longue liste par morceaux : `pas` lignes, puis « Voir plus ». Une autre `cle` repart du début. */
export function useMorceau<X>(liste: readonly X[], pas: number, cle = ""): [X[], ComponentChildren] {
  const [vu, setVu] = useState({ cle, n: pas });
  const n = vu.cle === cle ? vu.n : pas;
  const plus = liste.length > n && (
    <div class="d-suite">
      <B onClick={() => setVu({ cle, n: n + pas })}>Voir plus</B>
      <span class="d-doux">
        {fmtInt(n)} sur {fmtInt(liste.length)}
      </span>
    </div>
  );
  return [liste.slice(0, n), plus];
}

/** Un texte long se coupe à cinq lignes, avec « Lire la suite » seulement s'il est vraiment coupé. */
export function TexteLong({ children }: { children: string }) {
  const p = useRef<HTMLParagraphElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const [coupe, setCoupe] = useState(false);
  const long = children.length > 180 || children.split("\n").length > 5;
  useEffect(() => {
    const voir = () => p.current && !ouvert && setCoupe(p.current.scrollHeight > p.current.clientHeight + 2);
    voir();
    addEventListener("resize", voir);
    return () => removeEventListener("resize", voir);
  }, [children, ouvert]);
  return (
    <>
      <p ref={p} class={c("long", long && !ouvert && "court")}>
        {children}
      </p>
      {long && (coupe || ouvert) && (
        <button type="button" class="d-lire" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
          {ouvert ? "Réduire" : "Lire la suite"}
        </button>
      )}
    </>
  );
}

/** Un lien vers l'extérieur, coupé s'il est long. */
export const Lien = ({ href }: { href: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">
    {href.replace(/^https?:\/\//, "")}
  </a>
);
export const adresse = (chemin: string): string => `${basePath()}${chemin}`;

/* ---------- Les graphiques ---------- */

export const Cles = ({ liste }: { liste: readonly (readonly [string, string, boolean?])[] }) => (
  <ul class="d-cles">
    {liste.map(([t, coul, cours]) => (
      <li key={t}>
        <i class={cours ? "d-cours" : undefined} style={{ "--c": coul } as JSX.CSSProperties} />
        {t}
      </li>
    ))}
  </ul>
);

/** Une ligne par barre : nom, nombre, couleur, icône. */
export function Barres({ liste, teinte = T.bleu, pleines = false, dit = fmtInt }: { liste: readonly { nom: ComponentChildren; n: number; coul?: string; icone?: Icone }[]; teinte?: string; pleines?: boolean; dit?: (n: number) => string }) {
  const m = Math.max(...liste.map((x) => x.n), 1);
  return (
    <ul class={c("barres", pleines && "pleines")}>
      {liste.map((x, i) => (
        <li key={i}>
          <span>
            {x.icone && <Ic n={x.icone} />}
            {x.nom}
          </span>
          <span class="d-t">
            <i style={{ width: `${(x.n / m) * 100}%`, "--c": x.coul ?? teinte } as JSX.CSSProperties} />
          </span>
          <b>{dit(x.n)}</b>
        </li>
      ))}
    </ul>
  );
}

/** Le haut de l'échelle : un nombre rond juste au-dessus du plus grand, dont la moitié est entière. */
export function rond(m: number): number {
  const p = 10 ** Math.floor(Math.log10(Math.max(m, 1)));
  return [1, 1.2, 1.6, 2, 2.5, 3, 4, 5, 6, 8, 10].map((k) => Math.round(k * p * 10) / 10).find((k) => k >= m && Number.isInteger(k / 2)) ?? 2;
}
const Echelle = ({ m }: { m: number }) => (
  <div class="d-ech" aria-hidden="true">
    <span>{fmtInt(m)}</span>
    <span>{fmtInt(m / 2)}</span>
    <span>0</span>
  </div>
);

/** Ce que la bulle dit sous la souris ou le doigt : `data-dit` « nom|nombre », `data-series` « couleur=nom=nombre;… ». */
export const dit = (nom: string, nombre: string) => ({ "data-dit": `${nom}|${nombre}` });

export function Colonnes({ valeurs, noms, titre, teinte = () => T.bleu, un, des, encours = false }: { valeurs: readonly number[]; noms: readonly string[]; titre: string; teinte?: (i: number) => string; un: string; des?: string; encours?: boolean }) {
  const m = rond(Math.max(...valeurs, 0));
  const fines = valeurs.length > 16;
  return (
    <div class="d-graphe">
      <Echelle m={m} />
      <div class={c("cols", fines && "fines")} role="img" aria-label={`${titre}, détail dans le tableau`}>
        {valeurs.map((n, i) => {
          const cours = encours && i === valeurs.length - 1;
          return (
            <div key={i} {...dit(`${noms[i]}${cours ? ", en cours" : ""}`, pl(n, un, des))}>
              <span class="d-z">
                <i class={cours ? "d-cours" : undefined} style={{ height: `${(n / m) * 100}%`, "--c": teinte(i) } as JSX.CSSProperties} />
              </span>
              <small>{fines && i % 3 ? "\u00a0" : noms[i]!.replace(/ .*/, "")}</small>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface Courbe {
  nom: string;
  coul: string;
  valeurs: readonly number[];
}
/** Une ou plusieurs courbes sur les mêmes jours et la même échelle. */
export function Courbes({ courbes, noms, titre, grand = false }: { courbes: readonly Courbe[]; noms: readonly string[]; titre: string; grand?: boolean }) {
  const m = rond(Math.max(0, ...courbes.flatMap((x) => x.valeurs)));
  const n = noms.length;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const y = (v: number) => 100 - (v / m) * 100;
  // Lissée entre deux jours, à plat sur chacun : la courbe passe par chaque vrai nombre et ne dépasse jamais ses voisins.
  const trace = (v: readonly number[]) =>
    v.map((k, i) => {
      if (!i) return `M${x(0)} ${y(k)}`;
      const milieu = (x(i - 1) + x(i)) / 2;
      return `C${milieu} ${y(v[i - 1]!)} ${milieu} ${y(k)} ${x(i)} ${y(k)}`;
    }).join("");
  return (
    <div class={grand ? "d-grand1" : undefined}>
      <div class="d-graphe">
        <Echelle m={m} />
        <div class="d-ligne" role="img" aria-label={`${titre}, détail dans le tableau`}>
          {courbes.map((k) => (
            <svg key={k.nom} class="d-courbe" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ "--c": k.coul } as JSX.CSSProperties} aria-hidden="true">
              {courbes.length === 1 && <path class="d-a" d={`${trace(k.valeurs)}L${x(n - 1)} 100L${x(0)} 100Z`} />}
              <path d={trace(k.valeurs)} />
            </svg>
          ))}
          {noms.map((nom, i) => (
            <span key={i} data-dit={nom} data-series={courbes.map((k) => `${k.coul}=${k.nom}=${fmtInt(k.valeurs[i] ?? 0)}`).join(";")}>
              {courbes.map((k) => (
                <u key={k.nom} style={{ "--c": k.coul, bottom: `${((k.valeurs[i] ?? 0) / m) * 100}%` } as JSX.CSSProperties} />
              ))}
            </span>
          ))}
        </div>
      </div>
      <div class="d-bornes d-doux" aria-hidden="true">
        <span>{noms[0]}</span>
        {n > 2 && <span>{noms[Math.floor(n / 2)]}</span>}
        <span>{noms[n - 1]}</span>
      </div>
    </div>
  );
}

/** Un tout et ses parts : la bande, puis la légende avec chaque nombre. */
export function Parts({ liste, dit: ecrire = fmtInt }: { liste: readonly { nom: string; n: number; coul: string; icone?: Icone }[]; dit?: (n: number) => string }) {
  const t = liste.reduce((s, x) => s + x.n, 0) || 1;
  const p = (n: number) => `${Math.round((n / t) * 100)} %`;
  return (
    <>
      <div class="d-parts" aria-hidden="true">
        {liste
          .filter((x) => x.n > 0)
          .map((x) => (
            <i key={x.nom} style={{ flex: x.n, "--c": x.coul } as JSX.CSSProperties} {...dit(x.nom, `${ecrire(x.n)}, ${p(x.n)}`)}>
              {x.n / t > 0.09 && <b>{p(x.n)}</b>}
            </i>
          ))}
      </div>
      <ul class="d-legende">
        {liste.map((x) => (
          <li key={x.nom} style={{ "--c": x.coul } as JSX.CSSProperties}>
            {x.icone && <Ic n={x.icone} />}
            <span>{x.nom}</span>
            <b>{ecrire(x.n)}</b>
            <small class="d-doux">{p(x.n)}</small>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Le rond qui se remplit : combien, sur combien. */
export const Anneau = ({ part, children }: { part: number; children: ComponentChildren }) => (
  <div class="d-anneau" style={{ "--p": `${Math.max(0, Math.min(100, part))}%` } as JSX.CSSProperties}>
    <div>{children}</div>
  </div>
);
