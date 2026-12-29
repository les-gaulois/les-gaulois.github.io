// Le verrou graphify, demandé par le pilote le 29 décembre 2026 : aucune recherche dans le code
// tant que la carte du projet n'a pas été interrogée pour la demande en cours.
// Branché dans .claude/settings.json (« hooks »). Pour l'enlever : retirer ce bloc « hooks ».
// Sans carte sur le poste (autre ordinateur, GitHub), il ne fait rien.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const entree = JSON.parse(readFileSync(0, 'utf8') || '{}');
const evenement = entree.hook_event_name;
const projet = resolve(process.env.CLAUDE_PROJECT_DIR || entree.cwd || '.');

// La carte est dans le dossier principal, partagé par tous les worktrees.
function trouverLaCarte() {
  try {
    const git = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
      cwd: projet,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const carte = join(dirname(git), 'graphify-out', 'graph.json');
    return existsSync(carte) ? carte.replaceAll('\\', '/') : null;
  } catch {
    return null;
  }
}

const carte = trouverLaCarte();
if (!carte) process.exit(0);

const session = String(entree.session_id || 'sans-nom').replace(/[^\w-]/g, '');
const temoin = join(tmpdir(), `gal-carte-lue-${session}`);
const consigne =
  `interroge d'abord la carte graphify, seule dans sa commande : graphify.exe explain "NomDuFichierOuDeLaFonction" --graph ${carte} ` +
  '(aussi : query "…", path "A" "B" ; exécutable : voir la mémoire carte-graphify). Ensuite, ne lire que ce que la carte désigne.';

const repondre = (sortie) =>
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: evenement, ...sortie } }));

// L'exécutable est souvent rangé dans une variable : « G=…/graphify.exe; $G explain … » compte aussi.
const INTERROGE = /(?:graphify(?:\.exe)?|\$\{?\w+\}?)["']?\s+(?:explain|query|path)\s/;
const CHERCHE =
  /^(?:(?:(?:if|while|until|do|then|else|elif|time|command|\w+=\S*)\s+|[({!]\s*))*(?:(?:e|f)?grep|rg|ag|find|git(?:\s+-C\s+\S+)?\s+grep|select-string|sls|findstr)(?:\.exe)?\s/i;
const CHERCHE_PLUS_LOIN = /\bxargs\b[^|;&]*\b(?:grep|rg)\s|\$\(\s*(?:grep|rg|find)\s|get-childitem[^;]*\|\s*select-string/i;

// Un grep placé après un « | » ne fait que trier la sortie d'une autre commande : il passe.
function estUneRecherche(commande) {
  const nue = commande.replace(/<<-?\s*['"]?(\w+)['"]?[\s\S]*?\n\s*\1\b/g, '');
  return CHERCHE_PLUS_LOIN.test(nue) || nue.split(/&&|\|\||;|\n/).some((bout) => CHERCHE.test(bout.trim()));
}

function horsDuProjet(chemin) {
  if (!chemin) return false;
  const net = (texte) => resolve(projet, texte).replaceAll('\\', '/').toLowerCase();
  const racine = net(dirname(dirname(carte)));
  return net(chemin) !== racine && !net(chemin).startsWith(`${racine}/`);
}

const outil = entree.tool_name;
const commande = String(entree.tool_input?.command ?? '');

if (evenement === 'SessionStart') {
  rmSync(temoin, { force: true });
  repondre({ additionalContext: `Règle du pilote, tenue par un verrou : avant toute recherche dans le code, ${consigne}` });
} else if (evenement === 'UserPromptSubmit') {
  rmSync(temoin, { force: true });
} else if (evenement === 'PostToolUse') {
  // Une question sans réponse, ou une panne de graphify, n'ouvre rien : la reposer autrement (query, autre nom).
  const reponse = JSON.stringify(entree.tool_response ?? '');
  if (INTERROGE.test(commande) && /\d+ nodes found|Shortest path|No path|\bNode: /.test(reponse)) {
    writeFileSync(temoin, new Date().toISOString());
  }
} else if (evenement === 'PreToolUse' && !existsSync(temoin)) {
  const recherche =
    outil === 'Grep' || outil === 'Glob' ? !horsDuProjet(entree.tool_input?.path) : estUneRecherche(commande);
  if (recherche) {
    repondre({
      permissionDecision: 'deny',
      permissionDecisionReason: `Verrou graphify : la carte n'a pas été interrogée pour cette demande. Avant de chercher, ${consigne}`,
    });
  }
}
