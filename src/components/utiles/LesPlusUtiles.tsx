import { useRef, useState } from "preact/hooks";
import { IconeDAxe, IconeDeTitre } from "../BilanDesGaulois";
import { fmtInt, fmtRank, NO_DATA } from "../../lib/format";
import { motionAllowed } from "../../lib/fx/motion";
import { NOM_DE_LA_COLONNE, NOM_DU_TITRE, TITRES, type Titre } from "../../lib/rejeu/bilan-ecran";

interface Image {
  image: string;
  largeur: number;
  hauteur: number;
}
export interface LigneUtile {
  nom: string;
  parties: number;
  rang: number;
  valeurs: Record<"utilite" | Titre, number | null>;
  titres: Record<Titre, number>;
  /** Les places gagnées ou perdues avec les parties du jour ; `null` : nouveau au classement. */
  mouvement: number | null;
  fiche: string;
  portrait: Image | null;
}

/** Les dix premiers d'emblée : le classement entier faisait treize écrans sur téléphone. */
const PREMIERS = 10;
/** De 0 au double de la part moyenne : 100 au milieu, pleine au-delà de 200. */
const part = (v: number | null): string => `${Math.min(100, Math.max(0, (v ?? 0) / 2))}%`;
const places = (n: number) => (n > 1 ? `${fmtInt(n)} places` : "1 place");

function Mouvement({ m }: { m: number | null }) {
  if (m === 0) return <span class="ut-mouvement" />;
  if (m === null) return <span class="ut-mouvement" data-sens="nouveau" data-testid="utiles-mouvement">nouveau</span>;
  return (
    <span class="ut-mouvement tnum" data-sens={m > 0 ? "monte" : "descend"} data-testid="utiles-mouvement">
      <span aria-hidden="true">{m > 0 ? "▲" : "▼"} {fmtInt(Math.abs(m))}</span>
      <span class="sr-only">{m > 0 ? "gagne" : "perd"} {places(Math.abs(m))} avec les parties du jour</span>
    </span>
  );
}

/**
 * Le classement de l'utilité (maquette validée par le pilote le 29 décembre 2026) : à gauche le Gaulois choisi sur sa pile de
 * lingots et ses quatre jauges, à droite la liste, triée par l'utilité ou par une colonne. Le rang de l'utilité est celui du
 * site ; trié par une colonne, le numéro est la place dans cette colonne, égalités comprises.
 */
export default function LesPlusUtiles({ lignes, ombre }: { lignes: LigneUtile[]; ombre: Image }) {
  const [tri, setTri] = useState<"utilite" | Titre>("utilite");
  const [nom, setNom] = useState(lignes[0]!.nom);
  const [tout, setTout] = useState(false);
  const heros = useRef<HTMLDivElement>(null);
  const l = lignes.find((x) => x.nom === nom) ?? lignes[0]!;
  const rangees = tri === "utilite" ? lignes : [...lignes].sort((a, b) => (b.valeurs[tri] ?? -1) - (a.valeurs[tri] ?? -1) || a.rang - b.rang);
  const place = (x: LigneUtile): string => {
    if (tri === "utilite") return fmtInt(x.rang);
    const v = x.valeurs[tri];
    return v === null ? NO_DATA : fmtInt(1 + lignes.filter((y) => (y.valeurs[tri] ?? -1) > v).length);
  };
  const montrer = (n: string): void => {
    setNom(n);
    if (innerWidth < 860) heros.current?.scrollIntoView({ block: "center", behavior: motionAllowed() ? "smooth" : "auto" });
  };
  const g = l.portrait ?? ombre;

  return (
    <section class="ut" aria-label="Le classement" data-testid="utiles-classement">
      <div class="ps-choix" role="group" aria-label="Trier par">
        <button type="button" aria-pressed={tri === "utilite"} onClick={() => setTri("utilite")}>Utilité</button>
        {TITRES.map((t) => (
          <button key={t} type="button" data-axe={t} aria-pressed={tri === t} onClick={() => setTri(t)}><IconeDAxe axe={t} />{NOM_DE_LA_COLONNE[t]}</button>
        ))}
      </div>
      <div class="ut-duo">
        <div class="ut-heros" ref={heros}>
          <p class="ut-rang">{fmtRank(l.rang)}</p>
          <h2><a href={l.fiche}>{l.nom}</a></h2>
          <p class="ut-score"><strong>{fmtInt(l.valeurs.utilite!)}</strong> d'utilité, sur {fmtInt(l.parties)} parties</p>
          <img class={l.portrait ? "ps-gaulois" : "ps-gaulois ps-sans"} src={g.image} width={g.largeur} height={g.hauteur} style={{ "--l": g.largeur }} alt="" />
          <div class="ut-pile" style={{ height: `${Math.max(20, Math.min(12, Math.round((l.valeurs.utilite! - 60) / 10)) * 20)}px` }} aria-hidden="true" />
          <dl class="ut-axes ps-verre">
            {TITRES.map((t) => (
              <div key={t} data-axe={t}>
                <dt><IconeDAxe axe={t} />{NOM_DE_LA_COLONNE[t]}</dt>
                <dd class="tnum">{l.valeurs[t] === null ? NO_DATA : fmtInt(l.valeurs[t])}</dd>
                <dd class="ut-jauge" style={{ "--w": part(l.valeurs[t]) }} aria-hidden="true" />
                <dd class="ut-titre">{l.titres[t] > 0 && <><IconeDeTitre axe={t} />{NOM_DU_TITRE[t]}, {fmtInt(l.titres[t])} fois</>}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div class="ps-verre ut-liste">
          <ol>
            {rangees.map((x, i) => {
              const p = x.portrait ?? ombre;
              return (
                <li key={x.nom} data-testid="utiles-ligne" data-choisi={x.nom === nom ? "" : undefined} hidden={!tout && i >= PREMIERS}>
                  <button type="button" class="ut-montrer" aria-pressed={x.nom === nom} aria-label={`Montrer ${x.nom}`} onClick={() => montrer(x.nom)} />
                  <em class="tnum">{place(x)}</em>
                  {tri === "utilite" ? <Mouvement m={x.mouvement} /> : <span class="ut-mouvement" />}
                  <span class="ps-tete-g" aria-hidden="true"><img class={x.portrait ? undefined : "ps-sans"} src={p.image} width={p.largeur} height={p.hauteur} alt="" loading="lazy" decoding="async" /></span>
                  <span class="ut-nom"><a href={x.fiche}>{x.nom}</a><small class="tnum">{fmtInt(x.parties)} parties</small></span>
                  <span class="ut-jauge" data-axe={tri === "utilite" ? undefined : tri} style={{ "--w": part(x.valeurs[tri]) }} aria-hidden="true" />
                  <strong class="tnum" data-axe={tri === "utilite" ? undefined : tri}>{x.valeurs[tri] === null ? NO_DATA : fmtInt(x.valeurs[tri])}<span class="sr-only"> {tri === "utilite" ? "d'utilité" : `en ${NOM_DE_LA_COLONNE[tri].toLowerCase()}`}</span></strong>
                  <span class="ut-quatre" aria-hidden="true">{TITRES.map((t) => <i key={t} data-axe={t} style={{ height: part(x.valeurs[t]) }} />)}</span>
                </li>
              );
            })}
          </ol>
          {!tout && lignes.length > PREMIERS && <button type="button" class="ut-suite" data-testid="utiles-suite" onClick={() => setTout(true)}>Voir les {fmtInt(lignes.length - PREMIERS)} suivants</button>}
        </div>
      </div>
      <p class="ut-note">L'artillerie ne compte pas dans l'utilité. La flèche : les places gagnées ou perdues avec les parties du jour.</p>
    </section>
  );
}
