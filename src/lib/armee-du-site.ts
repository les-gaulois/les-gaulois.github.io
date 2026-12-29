/** L'armée de l'accueil avec les Gaulois relevés avant la construction, fabriquée une seule fois pour la page et ses deux fichiers. */
import { gauloisEnVedette } from "./accueil-jeu";
import { fabriquerLArmee, versionDeLArmee, type DonneesDeLArmee } from "./armee-accueil";
import { loadMembers } from "./data";
import { FAMILIERS_MEMBRES_FILE, familiersDuCache } from "./familiers-joueurs";
import { gauloisDuSite, portraitDuGaulois } from "./gaulois-site";
import { tenueOf } from "./gaulois-sprite";
import { rareteDuCadre } from "./village/vitrine";
import { vitrinePublique } from "./village/vitrine-publique";

let faite: Promise<{ planche: Buffer; donnees: DonneesDeLArmee; version: string }> | null = null;

async function fabriquer() {
  const tenues = gauloisDuSite();
  const vitrine = vitrinePublique(loadMembers()?.members ?? [], (id) => portraitDuGaulois(id) !== null);
  const familiers = familiersDuCache(FAMILIERS_MEMBRES_FILE, vitrine.map((g) => g.id));
  const lignes = vitrine.flatMap((g) => {
    const tenue = tenueOf(tenues, g.id);
    return tenue ? [{ ...g, tenue, rarete: rareteDuCadre(tenue) }] : [];
  });
  // Les mêmes six Gaulois en vedette que les scènes suivantes : leur arme s'anime
  const vedettes = new Set(gauloisEnVedette(lignes, 6).map((g) => g.id));
  const armee = await fabriquerLArmee(lignes.map((g) => ({ nom: g.pseudo, victoires: g.victoires, tenue: g.tenue, familier: familiers.get(g.id) ?? null, geste: vedettes.has(g.id) })));
  return { ...armee, version: versionDeLArmee(armee.planche, armee.donnees) };
}

export const armeeDuSite = (): NonNullable<typeof faite> => (faite ??= fabriquer());
