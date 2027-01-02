<!-- Partie de docs/DIRECTION.md : « La bienvenue et le parrain ». Sommaire et ordre des parties : docs/DIRECTION.md. -->

## La bienvenue et le parrain

Pièce de la maquette « Le Discord rangé », validée le 1er janvier 2027. Chaque arrivée sur le serveur est saluée dans 💬 général, avec la photo du nouveau sur l'étendard du clan et quatre Gaulois autour. Un membre peut l'accueillir : il gagne 1 000 statères s'ils passent 20 minutes ensemble en vocal.

- **La bienvenue** : le robot lit chaque minute le salon « nouveaux » (`accueilTic`), le message d'arrivée de Discord ou l'image qui le remplace, sous le même numéro. Une arrivée par minute, de moins de deux heures, une seule fois, et pas deux fois dans la même journée pour qui sort et revient. Ni les robots, ni un nom qui est une adresse. Le tout premier passage ne note que le point de départ. Sans photo lisible, l'initiale.
- **L'ancien salut** du salon général (README, « Les arrivées sur le serveur Discord ») se tait de lui-même dès que `/ranger` a noté « général » et « nouveaux » (`src/lib/arrivees-robot.ts`) ; l'image du salon « nouveaux » reste.
- **Rejoindre le clan** ouvre le formulaire des tickets : le robot reprend le bouton de leur panneau, avec ses réglages. Sans panneau, un lien vers la page du site.
- **Qui peut être parrain** : un compte du site relié à son Discord, et son premier Gaulois. Pas besoin d'être validé. Ni suspendu, ni en essai du mode GOD. Un seul nouveau à la fois, un seul parrain par nouveau, jamais soi-même.
- **Qui est nouveau** : pas qui a déjà eu son parrain, ni qui a un compte du site depuis plus d'une semaine. Il est salué, sans le bouton. Un second compte Discord tout neuf, lui, ne se reconnaît pas.
- **S'engager** demande d'avoir 500 statères, sans les prendre. Le nouveau a 30 minutes pour répondre ; lui seul le peut. S'il dit non, personne ne le lui redemande.
- **Au oui**, et seulement là, 500 statères du parrain sont mis de côté, et il a 2 heures. S'il ne les a plus, tout s'annule et les deux le savent.
- **20 minutes ensemble**, en plusieurs fois s'il le faut : le même vocal, hors du salon des absents, sans casque coupé. Un relevé par minute, pour les seules missions en cours.
- **Le parrain attend seul** : le nouveau est mentionné une fois. Après 10 minutes sans lui, le parrain est libre. L'attente repousse la fin d'autant, et repart de zéro quand le nouveau revient.
- **Une panne ne punit personne** : une minute que Discord n'a pas pu donner repousse la fin d'une minute. Deux heures sans rien pouvoir lire : la mission s'annule.
- **Les fins** : réussie, 500 rendus et 1 000 gagnés ; ratée, 500 perdus, dit en message privé seulement ; refus, pas de réponse, nouveau absent ou parti, panne : rien de perdu. Le bouton « Je l'accueille » revient alors pour un autre membre, sauf après un refus. Un nouveau ne rapporte qu'une fois, à vie, même s'il revient.
- **Les statères** : natures `parrain_mise`, `parrain_rendu` et `parrain_gain` du journal. Un index unique y refuse une seconde ligne pour la même mission.
- **Ce que le robot dit** est une file en base (`internal.parrain_envois`) : un clic envoie aussitôt, le passage de la minute envoie le reste, deux images au plus. Un message raté est essayé trois fois. Les messages devenus inutiles s'effacent du salon : à la fin, il ne reste que la bienvenue.
- **Ce qui est gardé** (`internal.arrivees`) : le numéro Discord, le nom et l'adresse de la photo de l'arrivant, 30 jours ; ensuite, le seul numéro s'il a eu son parrain, pour ne jamais payer deux fois. Lu par la seule clé de service.
- **Droits du robot** : dans « nouveaux », voir le salon et les anciens messages ; dans général et dans les vocaux, voir, se connecter (vocaux), envoyer des messages et joindre des fichiers. Il lit les vocaux joueur par joueur, et seulement ceux qu'il peut voir.

**Le code** : `supabase/functions/code-discord/accueil.ts`, migration `20270102000400_parrains.sql`, images `bienvenue`, `engagement`, `ensemble` et `finDuParrain` d'`atelier/images.ts`. Essais : `tests/unit/accueil-discord.test.ts`, sur un faux Discord et un vrai Postgres.
