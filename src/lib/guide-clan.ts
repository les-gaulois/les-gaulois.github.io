/**
 * Le poste de défense, chapitre 4 du guide du clan (content/guide-clan/), pour son image sur Discord (/guide) : des règles
 * du jeu OpenFront, que le clan a vérifiées le 6 novembre 2026 sur son code public (AGPL-3.0), v0.35.12. Si le jeu change,
 * corriger le chapitre et ces valeurs ensemble ; tests/unit/guide-clan.test.ts les compare.
 */

/** Sa portée en tuiles, puis ce qu'il multiplie : les pertes de l'attaquant et le coût de vitesse. */
export const POSTE = { portee: 30, pertes: 5, vitesse: 3 } as const;
