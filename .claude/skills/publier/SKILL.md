---
name: publier
description: Met le site GAL en ligne sans demander d'accord, de bout en bout — entrée dans les nouveautés du site, vérifications complètes, relecture, synchronisation avec origin/main (le robot y pousse des données chaque heure), commit par fichiers nommés, push sur main, suivi de la GitHub Action et contrôle du site publié. À utiliser dès qu'un changement est prêt, pour toute mise en ligne, et avec /publier.
---

# Publier

Un push sur `main` lance `.github/workflows/site.yml` : `npm test`, build, puis publication sur GitHub Pages. La collecte des données (`update-data`) ne tourne pas sur un push : elle tourne toutes les heures, lancée par la tâche « Collecte GAL » de cron-job.org à la minute 53 et par le planning de GitHub à la minute 23. Elle pousse elle-même dans `data/`, donc `origin/main` avance sans toi.

Tu n'as pas besoin d'accord pour publier. Tu as besoin que tout passe.

## 1. Noter la nouveauté

Si un visiteur ou l'encadrement peut remarquer le changement, ajouter son entrée en tête de `content/nouveautes.json`, à la date du jour à Paris : `kind` (`nouveau`, `ameliore`, `corrige` ou `retire`), un titre court, une ou deux phrases simples (200 caractères au plus) sur ce qui change pour le visiteur, et au besoin `link` vers la page concernée. Rien d'inventé : le texte décrit ce que fait le changement, sans promesse. Ni les données du robot, ni les tests, ni la documentation n'y vont. Plusieurs commits d'un même changement font une seule entrée. Format détaillé : `README.md`, « Mettre à jour les contenus ».

Donner son rang à l'entrée, sans quoi la page redevient illisible. Depuis le 17 novembre 2026 (demande du pilote : « trier par nouveauté utile pour les joueurs », il y a plus de 40 mises à jour par jour), chaque entrée porte au besoin un rang, `rank` : `"top"` pour ce qu'un joueur doit retenir (une nouvelle page, un nouveau jeu, une nouvelle commande : quelques-unes par jour au plus), `"minor"` pour une retouche ou une correction (apparence, rangement, prix ajusté, bug), `"staff"` pour ce qui ne concerne que l'équipe gauloise (Direction, administration, outils du staff). Sans rang, c'est une nouveauté ordinaire pour les joueurs. La page montre, par jour, les « top » en grandes cases, les ordinaires en lignes courtes, les « minor » dans un pli ; les « staff » restent dans le fichier et ne paraissent ni sur la page, ni dans le bouton de l'en-tête, ni sur Discord. Le bouton, le point rouge et le message Discord ne suivent que les « top » et les ordinaires.

## 2. Vérifier

Suivre la skill `verifier` jusqu'au bout. Un contrôle qui échoue arrête la publication.

## 3. Faire relire

Si le changement touche `src/lib/`, `scripts/`, `supabase/`, `tests/` ou plus d'une centaine de lignes : demander au sous-agent `relecteur` de relire le diff (`git diff origin/main...HEAD`, ou `git diff` si rien n'est encore committé). Corriger ce qu'il signale comme bloquant, puis, si du code a changé, relancer les contrôles de ce code (skill `verifier`, « Pendant le travail ») et une seule fois le build et l'e2e complets. Le relecteur tourne sur Sonnet : lui donner le diff et ce qu'il doit regarder, pas l'histoire de la tâche.

## 4. Se mettre à jour sur origin/main

```bash
git fetch origin
git status
```

- Travailler sur `main`. Si le travail est sur une autre branche ou un worktree, le ramener sur `main` par `git merge` ou `git rebase`, pas par une copie de fichiers.
- `git pull --rebase origin main`. En cas de conflit dans `data/` : garder la version d'`origin`, celle du robot, toujours. `data/meta.json` entier vient d'`origin`.
- Vérifier `data/history/` après le rebase : Git y garde parfois une vieille version sans signaler de conflit. Les fichiers doivent être ceux d'`origin/main` (`git diff origin/main -- data/` vide).
- Si le rebase a touché du code, refaire `npm run build` et `npm test` au minimum.

## 5. Composer le commit

- Ajouter chaque fichier par son nom : `git add src/pages/x.astro tests/e2e/outils-site.ts`. Jamais `git add -A`, `--all` ni `.`.
- Relire `git diff --cached --stat` puis `git diff --cached`. Doivent être absents : `.env`, tout fichier de `supabase/.temp/`, `public/generated/`, `dist/`, `test-results/`, un identifiant Discord, une clé, un fichier de `data/` modifié à la main.
- `git status` ne doit plus montrer de fichier modifié que tu voulais inclure.
- Message en français, une ligne, préfixe par domaine puis résumé à l'indicatif : `pages: ajoute la page Événements`, `design: resserre la grille des membres sur mobile`, `contenu: nouveau chapitre du guide`, `supabase: table des sondages`, `tests: couvre le tri par arrivée`, `docs: …`. Le préfixe `data:` est réservé au robot. Un corps de message explique le pourquoi quand ce n'est pas évident.

## 6. Pousser

```bash
git push origin main
```

Jamais de `--force`. Si le push est refusé parce qu'`origin` a avancé : revenir à l'étape 4.

Si le commit touche `.claude/` (réglages, verrou graphify, skills, sous-agents), mettre aussi à jour le dossier principal : l'application y lit les réglages de toutes les conversations, pas dans leur worktree. Resté au 8 novembre jusqu'au 29 décembre 2026, il a privé les conversations du verrou et fait tourner le relecteur sur Opus.

```bash
git -C C:/Users/Kraken/Desktop/gal merge --ff-only origin/main
```

## 7. Suivre l'Action

```bash
gh run list --workflow site.yml --limit 1
gh run watch <id> --exit-status
```

- Si `gh` manque ou n'est pas connecté : attendre trois minutes, puis lire <https://github.com/les-gaulois/les-gaulois.github.io/actions> ; dire dans le rapport que le suivi s'est fait sans `gh`.
- En cas d'échec : `gh run view <id> --log-failed`, corriger, et recommencer depuis l'étape 2. Le site reste sur sa version précédente tant que le build échoue : rien n'est cassé en ligne, mais rien n'est publié non plus.

## 8. Contrôler le site en ligne

Ouvrir <https://les-gaulois.github.io/> et la ou les pages changées. Vérifier qu'au moins un élément visible du changement est bien là, que le pied de page affiche « Dernière collecte » et « © OpenFront and Contributors », et que la page ne montre ni erreur ni bloc vide. GitHub Pages peut servir l'ancienne version une ou deux minutes : réessayer avant de conclure.

## Schéma Supabase

Un changement de schéma se met en ligne **avant** le site qui l'utilise, selon la skill `supabase`. Les variables GitHub `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` sont déjà posées : ne pas y toucher.

## Rapport

En français simple : ce qui est en ligne (une phrase par changement), le commit, le lien de l'exécution de l'Action, ce qui reste à faire ou à relire par un membre du clan (textes, parcours dans le jeu). Si quelque chose n'a pas pu être vérifié, le dire.
