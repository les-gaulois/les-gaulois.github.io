/** Le plan de la Direction : une page « À faire » et cinq familles. Le rang ne fait que l'affichage : chaque fonction du serveur revérifie. */
import type { IdDeFond } from "../../lib/jeu/fonds-du-jeu";
import type { Icone } from "./kit";

export type PageId = "afaire" | "demandes" | "comptes" | "journal" | "message" | "envoyes" | "evenements" | "sondages" | "semaine" | "images" | "salons" | "village" | "reglages" | "visites";

export const PAGES: Readonly<Record<PageId, { nom: string; icone: Icone; min: number; mots: string }>> = {
  afaire: { nom: "À faire", icone: "liste", min: 2, mots: "" },
  demandes: { nom: "Demandes", icone: "roles", min: 2, mots: "valider refuser entrer adhésion nouveau" },
  comptes: { nom: "Comptes", icone: "carte", min: 2, mots: "suspendre rétablir bannir rôle officier admin pseudo" },
  journal: { nom: "Journal", icone: "parchemin", min: 3, mots: "historique qui a fait" },
  message: { nom: "Écrire un message", icone: "plume", min: 2, mots: "annonce nouvelle publier accueil site discord embed carte envoyer" },
  envoyes: { nom: "Messages envoyés", icone: "enveloppe", min: 2, mots: "annonce accueil discord retirer modifier historique" },
  evenements: { nom: "Événements", icone: "soiree", min: 2, mots: "soirée calendrier rendez-vous entraînement" },
  sondages: { nom: "Sondages", icone: "urne", min: 2, mots: "vote question" },
  semaine: { nom: "Gaulois de la semaine", icone: "laurier", min: 2, mots: "gazette membre" },
  images: { nom: "Images", icone: "image", min: 3, mots: "photo logo discord" },
  salons: { nom: "Salons du robot", icone: "robot", min: 3, mots: "webhook robot brancher appels vocal discord" },
  village: { nom: "Tableau de bord", icone: "graphique", min: 2, mots: "graphiques courbes membres actifs partis fidèles statères économie marché ventes offres demandes" },
  reglages: { nom: "Prix et dons", icone: "etiquette", min: 2, mots: "rareté booster chance réglage statères don god cadeau" },
  visites: { nom: "Le site", icone: "ecran", min: 2, mots: "visiteurs pages activité panne openfront collecte" },
};

export interface Famille {
  id: string;
  nom: string;
  court: string;
  icone: Icone;
  fond: IdDeFond;
  pages: readonly PageId[];
}
export const FAMILLES: readonly Famille[] = [
  { id: "membres", nom: "Les membres", court: "Membres", icone: "ensemble", fond: "p6-oppidum", pages: ["demandes", "comptes", "journal"] },
  { id: "publier", nom: "Publier", court: "Publier", icone: "cor", fond: "p5-plaine", pages: ["message", "envoyes", "evenements", "sondages", "semaine", "images"] },
  { id: "robot", nom: "Salons du robot", court: "Robot", icone: "robot", fond: "p3-falaises", pages: ["salons"] },
  { id: "jeu", nom: "Mon Gaulois", court: "Le jeu", icone: "casque", fond: "p1-camp", pages: ["village", "reglages"] },
  { id: "site", nom: "Le site", court: "Le site", icone: "ecran", fond: "p8-lac", pages: ["visites"] },
];
export const FOND_D_ACCUEIL: IdDeFond = "p4-sommets";

/** Les adresses d'avant (et les raccourcis) mènent à la bonne partie d'une page. */
const ANCIENNES: Readonly<Record<string, readonly [PageId, string]>> = {
  ensemble: ["afaire", ""],
  annonces: ["envoyes", "site"],
  activite: ["visites", ""],
  etat: ["visites", "etat"],
  objectif: ["afaire", ""],
  discord: ["message", ""],
  fondateur: ["afaire", ""],
  revient: ["village", "membres"],
  economie: ["village", "stateres"],
  marche: ["village", "marche"],
  prix: ["reglages", "prix"],
  dons: ["reglages", "dons"],
};

const estUnePage = (h: string): h is PageId => Object.hasOwn(PAGES, h);

/** La page que montre une adresse, et ce qu'il faut y ouvrir. Une adresse inconnue mène à « À faire ». */
export function pageDeLAdresse(hash: string): { page: PageId; ouvrir: string } {
  const h = hash.replace(/^#/, "").replace(/^direction-(partie-)?/, "");
  if (estUnePage(h)) return { page: h, ouvrir: "" };
  const a = Object.hasOwn(ANCIENNES, h) ? ANCIENNES[h] : undefined;
  return a ? { page: a[0], ouvrir: a[1] } : { page: "afaire", ouvrir: "" };
}
export const permise = (page: PageId, rang: number): boolean => rang >= PAGES[page].min;
export const familleDe = (page: PageId): Famille | null => FAMILLES.find((f) => f.pages.includes(page)) ?? null;
/** Les familles que ce rang voit, chacune avec ses seules pages permises. */
export const famillesPour = (rang: number): Famille[] => FAMILLES.map((f) => ({ ...f, pages: f.pages.filter((p) => permise(p, rang)) })).filter((f) => f.pages.length > 0);
