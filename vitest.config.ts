import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Huit processus au plus : sans plafond, Vitest en lançait un par fil du processeur (31 sur le
  // poste du pilote), ce qui figeait l'écran quand d'autres sessions travaillaient (30 nov. 2026).
  // Vitest prend la valeur telle quelle : sur une petite machine (l'Action), on garde le défaut.
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    maxWorkers: Math.min(8, Math.max(1, availableParallelism() - 1)),
  },
});
