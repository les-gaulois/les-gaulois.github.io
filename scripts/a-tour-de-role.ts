// Fait passer les calculs lourds (build, tests, e2e, simulations) à tour de rôle sur le poste,
// en priorité basse. Le 30 novembre 2026, trois sessions qui construisaient, testaient et
// simulaient en même temps (85 processus Node, 36 navigateurs cachés, 5 Go de mémoire libre
// sur 32) figeaient l'écran du pilote une minute à la fois.
//
// La file est commune à toutes les copies du projet (worktrees) : son verrou vit dans le
// dossier Git partagé. Un verrou dont le processus est mort, ou plus vieux que 45 minutes,
// est repris. La priorité basse passe aux processus lancés (navigateurs de Playwright compris).
//
// Usage : npm run a-tour -- <commande> [arguments…]
// `npm run build`, `npm test` et `npm run test:e2e` y passent déjà d'eux-mêmes.
import { execFileSync, spawn } from "node:child_process";
import { closeSync, openSync, readFileSync, rmSync, statSync, writeSync } from "node:fs";
import { constants, setPriority, tmpdir } from "node:os";
import { join } from "node:path";

export interface Verrou {
  pid: number;
  commande: string;
  dossier: string;
  depuis: number;
}

/** Au-delà, un verrou est tenu pour abandonné même si son processus vit encore. */
export const VERROU_PERIME_MS = 45 * 60 * 1000;
const ATTENTE_ENTRE_ESSAIS_MS = 3000;
const NOM_DU_VERROU = "gal-a-tour-de-role.lock";

export function verrouAbandonne(
  verrou: Verrou | null,
  maintenant: number,
  vivant: (pid: number) => boolean,
): boolean {
  if (!verrou || !Number.isInteger(verrou.pid) || !Number.isFinite(verrou.depuis)) return true;
  if (maintenant - verrou.depuis > VERROU_PERIME_MS) return true;
  return !vivant(verrou.pid);
}

export function processusVivant(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (erreur) {
    return (erreur as NodeJS.ErrnoException).code === "EPERM";
  }
}

function lireVerrou(chemin: string): { brut: string; verrou: Verrou | null } | null {
  let brut: string;
  try {
    brut = readFileSync(chemin, "utf8");
  } catch {
    return null;
  }
  try {
    return { brut, verrou: JSON.parse(brut) as Verrou };
  } catch {
    return { brut, verrou: null };
  }
}

/** Prend le verrou s'il est libre ou abandonné ; sinon rend celui qui le tient. */
export function prendreLeVerrou(
  chemin: string,
  moi: Verrou,
  vivant: (pid: number) => boolean = processusVivant,
): { pris: true } | { pris: false; tenu: Verrou } {
  for (let essai = 0; essai < 3; essai++) {
    try {
      const fd = openSync(chemin, "wx");
      writeSync(fd, JSON.stringify(moi));
      closeSync(fd);
      return { pris: true };
    } catch (erreur) {
      // EPERM ou EBUSY : le fichier est en train d'être effacé, ou l'antivirus le tient. On réessaie.
      if (!["EEXIST", "EPERM", "EBUSY"].includes((erreur as NodeJS.ErrnoException).code ?? "")) throw erreur;
    }
    const lu = lireVerrou(chemin);
    if (!lu) continue;
    // Vide et tout neuf : une autre session vient de le créer et va y écrire.
    if (lu.brut === "" && verrouTouNeuf(chemin, moi.depuis)) break;
    if (!verrouAbandonne(lu.verrou, moi.depuis, vivant)) return { pris: false, tenu: lu.verrou as Verrou };
    // Relu juste avant d'effacer : on n'efface pas un verrou qu'un autre vient de reprendre.
    if (lireVerrou(chemin)?.brut === lu.brut) rmSync(chemin, { force: true });
  }
  const lu = lireVerrou(chemin);
  return { pris: false, tenu: lu?.verrou ?? { pid: 0, commande: "?", dossier: "?", depuis: moi.depuis } };
}

function verrouTouNeuf(chemin: string, maintenant: number): boolean {
  try {
    return maintenant - statSync(chemin).mtimeMs < 10_000;
  } catch {
    return false;
  }
}

export function rendreLeVerrou(chemin: string, pid: number): void {
  const lu = lireVerrou(chemin);
  if (lu?.verrou?.pid === pid) rmSync(chemin, { force: true });
}

function cheminDuVerrou(): string {
  try {
    const dossierGit = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (dossierGit) return join(dossierGit, NOM_DU_VERROU);
  } catch {
    // Hors d'un dépôt Git : la file reste commune au poste.
  }
  return join(tmpdir(), NOM_DU_VERROU);
}

/** Met entre guillemets ce que le shell couperait ou interpréterait. */
export function citer(argument: string): string {
  return /^[\w@%+=:,./\\-]+$/.test(argument) ? argument : `"${argument.replace(/"/g, '\\"')}"`;
}

const duree = (ms: number) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`);

async function attendreSonTour(chemin: string, commande: string): Promise<void> {
  const debut = Date.now();
  let annonce = false;
  for (;;) {
    const moi: Verrou = { pid: process.pid, commande, dossier: process.cwd(), depuis: Date.now() };
    const essai = prendreLeVerrou(chemin, moi);
    if (essai.pris) {
      if (annonce) console.log(`[à tour de rôle] À nous, après ${duree(Date.now() - debut)} d'attente.`);
      return;
    }
    if (!annonce) {
      const { tenu } = essai;
      console.log(
        `[à tour de rôle] « ${tenu.commande} » tourne déjà (${tenu.dossier}, depuis ${duree(Date.now() - tenu.depuis)}) : j'attends mon tour.`,
      );
      annonce = true;
    }
    await new Promise((fin) => setTimeout(fin, ATTENTE_ENTRE_ESSAIS_MS));
  }
}

async function main(): Promise<void> {
  const argumentsDeLaCommande = process.argv.slice(2);
  if (argumentsDeLaCommande.length === 0) {
    console.error("Usage : npm run a-tour -- <commande> [arguments…]");
    process.exit(2);
  }
  try {
    setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // Sans ce droit, la commande tourne à la priorité habituelle.
  }
  const commande = argumentsDeLaCommande.map(citer).join(" ");
  const chemin = cheminDuVerrou();
  // Une commande lancée depuis une autre déjà dans la file (le build dans les e2e) passe tout de suite.
  const dejaDansLaFile = process.env.GAL_A_TOUR === "1";
  if (!dejaDansLaFile) await attendreSonTour(chemin, commande);

  const liberer = () => {
    if (!dejaDansLaFile) rendreLeVerrou(chemin, process.pid);
  };
  const enfant = spawn(commande, { stdio: "inherit", shell: true, env: { ...process.env, GAL_A_TOUR: "1" } });
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      enfant.kill(signal);
      liberer();
      process.exit(130);
    });
  }
  enfant.on("error", (erreur) => {
    console.error(`[à tour de rôle] Lancement impossible : ${erreur.message}`);
    liberer();
    process.exit(1);
  });
  enfant.on("exit", (code) => {
    liberer();
    process.exit(code ?? 1);
  });
}

if (process.argv[1] && /a-tour-de-role\.ts$/.test(process.argv[1].split("\\").join("/"))) {
  void main();
}
