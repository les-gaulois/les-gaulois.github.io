/**
 * Les tailles de groupe d'une partie du clan : seul, à 2, à 3, à 4 et plus, selon le nombre de Gaulois qui l'ont jouée.
 * Elles venaient du simulateur de classement du QG, retiré avec lui le 28 novembre 2026 ; la fiche d'un membre et « Jouer
 * ensemble » sur Discord s'en servent encore.
 */

export const GROUP_SIZES = ["1", "2", "3", "4"] as const;
export type GroupSize = (typeof GROUP_SIZES)[number];
export const GROUP_LABELS: Record<GroupSize, string> = { "1": "Seul", "2": "À 2", "3": "À 3", "4": "À 4 et plus" };
export const groupOf = (clanPlayers: number): GroupSize => (clanPlayers >= 4 ? "4" : clanPlayers === 3 ? "3" : clanPlayers === 2 ? "2" : "1");
