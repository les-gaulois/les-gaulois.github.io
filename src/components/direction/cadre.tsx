/**
 * Le cadre de la Direction : ce que chaque page partage. Le volet de droite, la question avant ce qui ne se rattrape pas, le
 * message du bas avec « Annuler » quand le geste se défait vraiment, et la bulle des graphiques.
 */
import { createContext, type ComponentChildren } from "preact";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Me } from "../../lib/compte/types";
import { messageOf } from "../compte/common";
import type { Tenue } from "../../lib/gaulois";
import { B, c } from "./kit";

export interface Question {
  titre: string;
  texte: ComponentChildren;
  /** Le bouton dit l'action elle-même. */
  oui: string;
  /** Ce que le oui lance. Un refus du serveur s'écrit dans la question, qui reste ouverte. */
  faire: () => Promise<unknown>;
}
export interface Message {
  texte: string;
  mal?: boolean;
  /** Ce qui défait le geste, pour de vrai, sur le serveur. */
  annuler?: () => Promise<unknown>;
}
export interface Cadre {
  me: Me;
  rang: number;
  /** Le Gaulois d'un membre, par son nom sur le site. */
  tenue: (nom: string | null | undefined) => Tenue | null;
  page: string;
  /** Va à une page ; `ouvrir` : ce que la page doit montrer en arrivant (un volet, un filtre). */
  aller: (page: string, ouvrir?: string) => void;
  /** Ce qu'il faut ouvrir en arrivant, une seule fois. */
  prendre: () => string;
  dire: (texte: string) => void;
  mess: (m: Message | string) => void;
  demander: (q: Question) => void;
  /** Lance une action du serveur, dit ce qu'elle a donné. Vrai si elle est faite. */
  agir: (faire: () => Promise<unknown>, m: Message | string) => Promise<boolean>;
  occupe: boolean;
}
export const CadreContexte = createContext<Cadre | null>(null);
export function useCadre(): Cadre {
  const x = useContext(CadreContexte);
  if (!x) throw new Error("hors de la Direction");
  return x;
}

/** Après la fermeture d'une fenêtre dont le bouton d'origine a disparu, le focus va au titre de la page. */
const rendreLeFocus = () =>
  requestAnimationFrame(() => {
    const e = document.activeElement;
    if (!document.querySelector("dialog[open]") && (!e || e === document.body)) document.querySelector<HTMLElement>(".d-app h1")?.focus({ preventScroll: true });
  });

/** Le volet de droite. Un texte commencé ne se perd pas sur un clic à côté. */
export function Volet({ titre, pied, onFermer, children }: { titre: string; pied?: ComponentChildren; onFermer: () => void; children: ComponentChildren }) {
  const boite = useRef<HTMLDialogElement>(null);
  const sale = useRef(false);
  const { demander } = useCadre();
  useLayoutEffect(() => {
    const d = boite.current;
    d?.showModal();
    d?.querySelector<HTMLElement>("h2")?.focus();
    return () => {
      d?.close();
      rendreLeFocus();
    };
  }, []);
  const quitter = () => {
    if (!sale.current) return onFermer();
    demander({ titre: "Fermer sans enregistrer ?", texte: "Ce que vous avez écrit sera perdu.", oui: "Fermer quand même", faire: () => Promise.resolve(onFermer()) });
  };
  return (
    <dialog
      ref={boite}
      class="d-volet"
      aria-labelledby="d-vtitre"
      data-testid="direction-volet"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        quitter();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && quitter()}
      onInput={(e) => {
        const x = e.target as HTMLInputElement;
        if (x.type !== "search" && x.type !== "radio") sale.current = true;
      }}
    >
      <div class="d-dedans">
        <header>
          <h2 id="d-vtitre" tabIndex={-1}>
            {titre}
          </h2>
          <B petit onClick={quitter}>
            Fermer
          </B>
        </header>
        <div class="d-mil">{children}</div>
        {pied && <footer>{pied}</footer>}
      </div>
    </dialog>
  );
}

/** La question avant ce qui ne se rattrape pas, avec les mots de l'action. */
export function QuestionPosee({ q, onFin }: { q: Question; onFin: () => void }) {
  const boite = useRef<HTMLDialogElement>(null);
  const [occupe, setOccupe] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  useLayoutEffect(() => {
    const d = boite.current;
    d?.showModal();
    d?.querySelector<HTMLElement>("[data-non]")?.focus();
    return () => {
      d?.close();
      rendreLeFocus();
    };
  }, []);
  const oui = async () => {
    if (occupe) return;
    setOccupe(true);
    setRefus(null);
    try {
      await q.faire();
      onFin();
    } catch (e) {
      setRefus(messageOf(e));
      setOccupe(false);
    }
  };
  return (
    <dialog
      ref={boite}
      class="d-question"
      aria-labelledby="d-qtitre"
      aria-describedby="d-qtexte"
      data-testid="direction-question"
      onCancel={(e) => {
        e.preventDefault();
        if (!occupe) onFin();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && !occupe && onFin()}
    >
      <h2 id="d-qtitre">{q.titre}</h2>
      <div class="d-dit" id="d-qtexte">
        {q.texte}
      </div>
      <div role="alert">{refus && <p class="d-err">{refus}</p>}</div>
      <div class="d-rang">
        <B sorte="r" disabled={occupe} onClick={() => void oui()}>
          {occupe ? "Un instant…" : q.oui}
        </B>
        <B data-non disabled={occupe} onClick={onFin}>
          Annuler
        </B>
      </div>
    </dialog>
  );
}

/** Le message du bas : quatre secondes, dix avec « Annuler ». Il attend tant que la souris ou le clavier est dessus. */
export function MessageDuBas({ m, onFin, onAnnuler }: { m: Message; onFin: () => void; onAnnuler: () => void }) {
  const boite = useRef<HTMLElement>(null);
  const [tenu, setTenu] = useState(false);
  useEffect(() => {
    // Rouvert à chaque message : il passe ainsi devant le volet, s'il y en a un.
    const e = boite.current;
    if (e?.matches(":popover-open")) e.hidePopover();
    e?.showPopover();
  }, [m]);
  useEffect(() => {
    if (tenu) return;
    const t = setTimeout(onFin, m.annuler ? 10_000 : m.mal ? 9000 : 4500);
    return () => clearTimeout(t);
  }, [m, tenu]);
  return (
    <aside ref={boite} popover="manual" class={c("mess", m.mal && "refuse")} data-testid="direction-mess" onPointerEnter={() => setTenu(true)} onPointerLeave={() => setTenu(false)} onFocusIn={() => setTenu(true)} onFocusOut={() => setTenu(false)}>
      <span role={m.mal ? "alert" : "status"}>{m.texte}</span>
      {m.annuler && (
        <button type="button" aria-keyshortcuts="Control+Z" onClick={onAnnuler}>
          Annuler
        </button>
      )}
    </aside>
  );
}

/** La bulle qui dit le nombre exact sous la souris ou le doigt. Le tableau replié redonne tout. */
export function Bulle() {
  const [b, setB] = useState<{ nom: string; nombre: string | null; series: string[][]; x: number; y: number } | null>(null);
  const boite = useRef<HTMLDivElement>(null);
  const pointe = useRef<Element | null>(null);
  useEffect(() => {
    const voir = (e: PointerEvent) => {
      const cible = e.target instanceof Element ? e.target.closest<HTMLElement>(".d-app [data-dit]") : null;
      if (cible === pointe.current) return;
      pointe.current?.classList.remove("d-pointe");
      pointe.current = cible;
      if (!cible) return setB(null);
      cible.classList.add("d-pointe");
      const [nom = "", nombre] = cible.dataset["dit"]!.split("|");
      const r = cible.getBoundingClientRect();
      const g = cible.closest(".d-graphe, .d-parts")?.getBoundingClientRect() ?? r;
      setB({ nom, nombre: nombre ?? null, series: (cible.dataset["series"] ?? "").split(";").filter(Boolean).map((x) => x.split("=")), x: r.left + r.width / 2, y: g.top });
    };
    const taire = () => {
      pointe.current?.classList.remove("d-pointe");
      pointe.current = null;
      setB(null);
    };
    document.addEventListener("pointerover", voir);
    document.addEventListener("pointerdown", voir);
    addEventListener("scroll", taire, { passive: true });
    return () => {
      document.removeEventListener("pointerover", voir);
      document.removeEventListener("pointerdown", voir);
      removeEventListener("scroll", taire);
    };
  }, []);
  useLayoutEffect(() => {
    const e = boite.current;
    if (!b || !e) return;
    const l = e.offsetWidth;
    e.style.left = `${Math.max(8, Math.min(b.x - l / 2, document.documentElement.clientWidth - l - 8))}px`;
    e.style.top = `${Math.max(8, b.y - e.offsetHeight - 6)}px`;
  }, [b]);
  return (
    <div ref={boite} class="d-bulle" aria-hidden="true" hidden={!b}>
      {b?.nombre && <b>{b.nombre}</b>}
      <span>{b?.nom}</span>
      {b?.series.map(([coul, nom, v]) => (
        <em key={nom}>
          <i style={{ background: coul }} />
          {nom}
          <b>{v}</b>
        </em>
      ))}
    </div>
  );
}
