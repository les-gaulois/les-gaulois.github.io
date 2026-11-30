/**
 * D'où vient l'idée d'un cosmétique, écrit en tout petit sous son nom, sur sa carte : « Inspiré de Luffy (One Piece) ».
 *
 * Demande du pilote, le 29 novembre 2026 : des objets, familiers et Gaulois uniques renommés (et parfois redessinés) en
 * clin d'œil à un film, un manga ou un dessin animé, « une imitation basée sur un modèle gaulois qui ne ressemble en rien
 * à l'œuvre originale ». C'est toujours notre Gaulois qui porte un vêtement ordinaire qu'on reconnaît : jamais le visage,
 * les cicatrices, le logo ni un dessin officiel du personnage, et son nom n'est écrit qu'ici, comme une mention. Rien
 * d'Astérix ni de Tintin.
 *
 * La clé est celle de la carte (`cleDeLObjet`, `cleDuFamilier`, `cleDuModele` de `fonds-objets`) : la liste se lit sans
 * charger le catalogue. Un test vérifie que chaque clé désigne une chose qui existe.
 */
export const INSPIRATIONS: Readonly<Record<string, string>> = {
  // Mangas et animés.
  "objet/tete/chapeau-paille": "Luffy (One Piece)",
  "objet/haut/gilet-laine": "Luffy (One Piece)",
  "objet/bas/braies-courtes": "Luffy (One Piece)",
  "objet/pieds/sandales": "Luffy (One Piece)",
  "objet/arme/jambon": "Luffy (One Piece)",
  "objet/tete/lunettes-forgeron": "Demon Slayer",
  "objet/haut/tablier-forgeron": "Demon Slayer",
  "objet/arme/marteau-forgeron": "Demon Slayer",
  "objet/arme/sabre-courbe": "Demon Slayer",
  "objet/tete/foulard-noue": "Naruto",
  "objet/tete/casquette": "Pokémon",
  "familier/carpe-doree": "Magicarpe (Pokémon)",
  "objet/tete/casque-or": "Les Chevaliers du Zodiaque",
  "objet/haut/armure-doree": "Les Chevaliers du Zodiaque",
  "objet/haut/armure-dragon": "Les Chevaliers du Zodiaque",
  "familier/chat-noir-aux-yeux-d-or": "Kiki la petite sorcière",
  // Disney, Pixar et DreamWorks.
  "objet/tete/tricorne": "Jack Sparrow (Pirates des Caraïbes)",
  "objet/haut/chemise-jabot": "Jack Sparrow (Pirates des Caraïbes)",
  "objet/haut/chemise-carreaux": "Woody (Toy Story)",
  "objet/tete/chapeau-feutre": "Woody (Toy Story)",
  "objet/bas/braies-bleues": "Woody (Toy Story)",
  "objet/pieds/bottes-eperons": "Woody (Toy Story)",
  "familier/cochon-tirelire": "Toy Story",
  "objet/tete/haut-de-forme": "Alice au pays des merveilles",
  "objet/arme/poele": "Raiponce",
  "objet/arme/fourchette-geante": "La Petite Sirène",
  "objet/arme/trident": "La Petite Sirène",
  "objet/arme/parapluie": "Mary Poppins",
  "objet/arme/balai": "Fantasia",
  "objet/tete/couronne-givre": "La Reine des neiges",
  "objet/bas/pantalon-bouffant": "Aladdin",
  "objet/tete/capuche": "Peter Pan",
  "objet/haut/tunique-verte": "Peter Pan",
  "familier/canard-dore-couronne": "Picsou",
  "familier/corbeau-freux": "Maléfique",
  "familier/loup-gris": "Le Petit Chaperon rouge",
  "familier/mouette-aux-frites": "Le Monde de Nemo",
  "familier/feu-follet": "Rebelle",
  "familier/rat-de-tranchee": "Ratatouille",
  "familier/ane-gris": "Shrek",
  "objet/tete/chapeau-panache": "Le Chat potté (Shrek)",
  "objet/pieds/bottes-cavalier": "Le Chat potté (Shrek)",
  "modele/squelette": "L'Étrange Noël de M. Jack",
  // Horreur.
  "objet/haut/tunique-rayee": "Freddy (Les Griffes de la nuit)",
  "objet/arme/rateau": "Freddy (Les Griffes de la nuit)",
  "objet/tete/masque-bois": "Jason (Vendredi 13)",
  "objet/tete/citrouille": "Sleepy Hollow",
  "objet/haut/cape-etoilee": "Dracula",
  "objet/arme/hache": "Shining",
  "objet/arme/arbalete": "The Walking Dead",
  "objet/tete/couronne-fleurs": "Midsommar",
  "objet/arme/talkie": "Stranger Things",
  // Grands films et séries.
  "objet/haut/cape-capuche": "Star Wars",
  "objet/haut/cape-voyage": "Le Seigneur des anneaux",
  "objet/arme/cor-guerre": "Le Seigneur des anneaux",
  "modele/magma": "Le Seigneur des anneaux",
  "familier/dragon-rouge": "Le Hobbit",
  "objet/haut/manteau-fourrure": "Game of Thrones",
  "familier/loup-blanc": "Game of Thrones",
  "modele/givre": "Game of Thrones",
  "objet/haut/pull-tricote": "Harry Potter",
  "objet/pieds/chaussettes-trouees": "Harry Potter",
  "familier/cerf-blanc": "Harry Potter",
  "objet/arme/marteau-guerre": "Thor",
  "objet/arme/chat": "James Bond",
  "objet/haut/poncho": "Le Bon, la Brute et le Truand",
  "objet/haut/gilet-cuir-cloute": "Mad Max",
  "objet/bas/kilt-carreaux": "Highlander",
  "objet/pieds/bottes-ecarlates": "Le Magicien d'Oz",
  "objet/tete/entonnoir": "Le Magicien d'Oz",
  "objet/tete/passoire": "Retour vers le futur",
  "objet/arme/epee": "La légende du roi Arthur",
  "objet/arme/arc": "Hunger Games",
  "familier/tortue-des-mares": "Les Tortues Ninja",
  "familier/souche-vive": "Groot (Les Gardiens de la Galaxie)",
  "modele/ovni": "E.T. l'extra-terrestre",
};

/** La mention d'une carte, par sa clé : « Luffy (One Piece) » ; `null` pour une idée du village. */
export const inspirationDeLaChose = (cle: string): string | null => INSPIRATIONS[cle] ?? null;

/**
 * La phrase sous le nom, l'article contracté comme en français : « Inspiré de Luffy (One Piece) », « Inspiré du Seigneur
 * des anneaux », « Inspiré des Tortues Ninja », « Inspiré de La Reine des neiges » ; `null` pour une idée du village.
 */
export function mentionDInspiration(cle: string): string | null {
  const source = inspirationDeLaChose(cle);
  if (!source) return null;
  if (source.startsWith("Le ")) return `Inspiré du ${source.slice(3)}`;
  if (source.startsWith("Les ")) return `Inspiré des ${source.slice(4)}`;
  return `Inspiré de ${source}`;
}
