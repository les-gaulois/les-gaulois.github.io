/**
 * Les Gaulois que le site montre en grand (accueil, classement, rivaux, progression) : ceux des membres au pseudo public
 * relevés à la construction, comme la vitrine des visiteurs, avec leur rareté la plus haute et leur bannière. Rien d'inventé.
 */
import sharp from "sharp";
import { gauloisEnVedette, type GauloisMontre } from "./accueil-jeu";
import { BANNIERES_MEMBRES_FILE, bannieresDuCache, fondsDesLignes } from "./bannieres-joueurs";
import { loadMembers } from "./data";
import { TENUE_DE_DEPART } from "./gaulois";
import { placeSprite, spritePixels, tenueOf } from "./gaulois-sprite";
import { gauloisDuSite, portraitDuGaulois } from "./gaulois-site";
import { rareteDuCadre } from "./village/vitrine";
import { vitrinePublique } from "./village/vitrine-publique";

let montres: GauloisMontre[] | null = null;

export function gauloisMontres(): GauloisMontre[] {
  if (montres) return montres;
  const tenues = gauloisDuSite();
  const vitrine = vitrinePublique(loadMembers()?.members ?? [], (id) => portraitDuGaulois(id) !== null);
  const fonds = fondsDesLignes(bannieresDuCache(BANNIERES_MEMBRES_FILE, vitrine.map((g) => g.id)));
  return (montres = vitrine.flatMap((g) => {
    const portrait = portraitDuGaulois(g.id);
    const tenue = tenueOf(tenues, g.id);
    return portrait ? [{ ...g, portrait, rarete: tenue ? rareteDuCadre(tenue) : null, banniere: fonds[g.id]?.image ?? null }] : [];
  }));
}

/** Ceux qu'on met en avant, l'adresse de leur image comprise. */
export const gauloisDeTete = (combien = 3): GauloisMontre[] => gauloisEnVedette(gauloisMontres(), combien);

export interface OmbreDeGaulois {
  image: string;
  largeur: number;
  hauteur: number;
}
let ombre: Promise<OmbreDeGaulois> | null = null;

/** Un Gaulois dans sa tenue de départ, en image écrite dans la page : l'ombre d'un joueur dont le site n'a pas le Gaulois. */
export function gauloisDeDepart(): Promise<OmbreDeGaulois> {
  return (ombre ??= (async () => {
    const place = placeSprite({ ...TENUE_DE_DEPART }, { axis: 0, bottom: 0, scale: 1 });
    if (!place) throw new Error("La tenue de départ ne dessine rien.");
    const { data, width, height } = spritePixels(place);
    const png = await sharp(data, { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9, palette: true }).toBuffer();
    return { image: `data:image/png;base64,${png.toString("base64")}`, largeur: width, hauteur: height };
  })());
}
