/**
 * Les 40 bannières de la boutique, celles du booster des bannières (30 novembre 2026) : identifiant, nom et rareté seulement.
 * Le catalogue des bannières (`supabase/functions/code-discord/bannieres/`) porte leurs dessins et pèse lourd ; il ne se
 * charge qu'à la demande (`charger` de Bannieres.tsx). Cette liste légère sert au marché et au booster, sans les dessins.
 * Les 20 trésors n'y sont jamais. Un test la compare au catalogue : un nom changé là-bas se recopie ici.
 */
/**
 * Les raretés d'une bannière, écrites ici : importer le type du dossier des bannières ouvrirait tout son graphe aux pages qui
 * lisent le marché (le test des feuilles suit aussi les imports de types).
 */
export type RareteDeBanniereDuBooster = "commun" | "peu-commun" | "epique" | "mystique" | "legendaire";

export interface BanniereDuBooster {
  id: string;
  nom: string;
  rarete: RareteDeBanniereDuBooster;
}

export const BANNIERES_DU_BOOSTER: readonly BanniereDuBooster[] = [
  { id: "poste-sur-la-crete", nom: "Le poste sur la crête", rarete: "commun" },
  { id: "ligne-de-front", nom: "La ligne de front", rarete: "commun" },
  { id: "ville-sous-alerte", nom: "La ville sous l'alerte", rarete: "peu-commun" },
  { id: "silo-ouvert", nom: "Le silo s'ouvre", rarete: "peu-commun" },
  { id: "champignon-au-crepuscule", nom: "Champignon au crépuscule", rarete: "epique" },
  { id: "barrage-anti-aerien", nom: "Le barrage anti-aérien", rarete: "epique" },
  { id: "salve-se-separe", nom: "La salve se sépare", rarete: "mystique" },
  { id: "aube-de-la-bombe-h", nom: "L'aube de la bombe H", rarete: "legendaire" },
  { id: "flotte-en-ligne", nom: "La flotte en ligne", rarete: "commun" },
  { id: "archipel-turquoise", nom: "L'archipel turquoise", rarete: "commun" },
  { id: "port-au-couchant", nom: "Le port au couchant", rarete: "peu-commun" },
  { id: "convoi-des-glaces", nom: "Le convoi des glaces", rarete: "peu-commun" },
  { id: "debarquement-a-l-aube", nom: "Le débarquement à l'aube", rarete: "epique" },
  { id: "bataille-de-nuit", nom: "La bataille de nuit", rarete: "epique" },
  { id: "mer-des-lueurs", nom: "La mer des lueurs", rarete: "mystique" },
  { id: "cuirasse-de-l-orage", nom: "Le cuirassé de l'orage", rarete: "legendaire" },
  { id: "dunes-et-oasis", nom: "Dunes et oasis", rarete: "commun" },
  { id: "banquise-du-nord", nom: "La banquise du Nord", rarete: "commun" },
  { id: "delta-verdoyant", nom: "Le delta verdoyant", rarete: "peu-commun" },
  { id: "terres-des-clans", nom: "Les terres des clans", rarete: "peu-commun" },
  { id: "cretes-au-levant", nom: "Crêtes au levant", rarete: "epique" },
  { id: "monde-de-nuit", nom: "Le monde de nuit", rarete: "epique" },
  { id: "pacte-de-lumiere", nom: "Le pacte de lumière", rarete: "mystique" },
  { id: "table-du-stratege", nom: "La table du stratège", rarete: "legendaire" },
  { id: "foret-doree", nom: "Forêt dorée", rarete: "commun" },
  { id: "plage-au-couchant", nom: "Plage au couchant", rarete: "commun" },
  { id: "cerisiers-en-fleurs", nom: "Cerisiers en fleurs", rarete: "peu-commun" },
  { id: "nuit-de-neige", nom: "Nuit de neige", rarete: "peu-commun" },
  { id: "nuit-des-citrouilles", nom: "Nuit des citrouilles", rarete: "epique" },
  { id: "feux-du-nouvel-an", nom: "Feux du nouvel an", rarete: "epique" },
  { id: "aurore-du-lac-gele", nom: "Aurore du lac gelé", rarete: "mystique" },
  { id: "eclipse-totale", nom: "Éclipse totale", rarete: "legendaire" },
  { id: "crepuscule-neon", nom: "Crépuscule néon", rarete: "commun" },
  { id: "mer-de-nuages", nom: "Mer de nuages", rarete: "commun" },
  { id: "salle-d-arcade", nom: "Salle d'arcade", rarete: "peu-commun" },
  { id: "grotte-aux-cristaux", nom: "Grotte aux cristaux", rarete: "peu-commun" },
  { id: "abysses-lumineuses", nom: "Les abysses", rarete: "epique" },
  { id: "forge-du-volcan", nom: "La forge du volcan", rarete: "epique" },
  { id: "sous-la-nebuleuse", nom: "Sous la nébuleuse", rarete: "mystique" },
  { id: "dragon-de-pierre", nom: "Le dragon de pierre", rarete: "legendaire" },
];

const PAR_ID = new Map(BANNIERES_DU_BOOSTER.map((b) => [b.id, b]));
/** La bannière de la boutique de cet identifiant ; `null` pour un trésor ou une inconnue. */
export const banniereDuBoosterParId = (id: string | null | undefined): BanniereDuBooster | null => (id ? (PAR_ID.get(id) ?? null) : null);
