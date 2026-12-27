/**
 * Poste une seule fois l'annonce « Une idée ? » dans le salon général (demande et texte validés par le pilote le 27 décembre
 * 2026), avec la mention du rôle « Membres [GAL] ». Lancé par `.github/workflows/annonce-idees.yml`, sur sa seule branche, avec
 * le robot des arrivées (secret DISCORD_BOT_TOKEN). Au moindre doute, rien ne part : salon ou rôle introuvable ou en double,
 * droit qui manque, annonce déjà là. Sans jeton, montre le message sans rien envoyer.
 *   npx tsx scripts/dessiner-propositions.ts && npx tsx scripts/envoyer-propositions.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { channelPermissions, DISCORD_API, USER_AGENT } from "../src/lib/arrivees-discord";
import { findChannel, GENERAL_KEYS, missingGeneralPermissions, readChannels } from "../src/lib/arrivees-general";
import { GUILD_ID } from "../src/lib/discord-commande";

const FICHIER = "boite-a-idees-des-gaulois.gif";
const LIEN = "https://les-gaulois.github.io/village/#conseil";
const ROLE = "🪖 - Membres [GAL]";
const LIRE_LES_ANCIENS = 1n << 16n;
const MENTIONNER = 1n << 17n;
const ALT =
  "Une idée ? Glisse-la dans la boîte ! Au coucher du soleil, quatre Gaulois autour d'une grosse boîte à idées en bois y lancent chacun leur parchemin : un nouveau jeu sur le site, un familier pour Mon Gaulois, une soirée entre Gaulois, un salon sur le Discord. À chaque idée, une ampoule s'allume.";

const TEXTE = [
  "## 💡 Ton idée peut faire grandir le clan",
  "Le site et le Discord avancent aussi grâce à toi. **N'hésite pas à proposer**, même une toute petite idée !",
  "",
  "🎮 **Mon Gaulois** : un jeu, un objet, un familier",
  "🌐 **Le site** : une page, une carte, une correction",
  "💬 **Le Discord** : un salon, un rôle, une commande",
  "🔥 **Les soirées** : un concours, un tournoi",
].join("\n");

const message = (role: string) => ({
  flags: 1 << 15,
  allowed_mentions: { parse: [], roles: [role] },
  attachments: [{ id: 0, filename: FICHIER, description: ALT }],
  nonce: "boite-a-idees-20261227",
  enforce_nonce: true,
  components: [
    { type: 10, content: `<@&${role}>` },
    {
      type: 17,
      accent_color: 0xf2c24b,
      components: [
        { type: 12, items: [{ media: { url: `attachment://${FICHIER}` }, description: ALT }] },
        { type: 10, content: TEXTE },
        { type: 14, divider: true, spacing: 1 },
        { type: 10, content: `### [Ouvrir la boîte à idées](${LIEN})\n-# Les autres Gaulois peuvent soutenir ton idée, et l'équipe gauloise peut te répondre.` },
        { type: 1, components: [{ type: 2, style: 5, label: "Proposer mon idée", emoji: { name: "💡" }, url: LIEN }] },
      ],
    },
  ],
});

const token = (process.env["DISCORD_BOT_TOKEN"] ?? "").trim().replace(/^Bot\s+/i, "");
const gif = readFileSync(join("test-results", "propositions", "une-idee.gif"));

/** Une raison lisible sur la page de l'exécution, publique : ni jeton, ni nom de joueur. */
class Arret extends Error {}

async function lire(chemin: string): Promise<unknown> {
  const r = await fetch(`${DISCORD_API}${chemin}`, { headers: { authorization: `Bot ${token}`, "user-agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Arret(`Discord a répondu ${r.status} à une lecture`);
  return r.json();
}

const simple = (nom: string): string => nom.normalize("NFKC").replace(/\uFE0F/g, "").replace(/\s+/g, " ").trim();

async function envoyer(): Promise<string> {
  const moi = (await lire("/users/@me")) as { id: string };
  const [roles, membre, salons] = (await Promise.all([lire(`/guilds/${GUILD_ID}/roles`), lire(`/guilds/${GUILD_ID}/members/${moi.id}`), lire(`/guilds/${GUILD_ID}/channels`)])) as [
    { id: string; name: string; permissions: string; mentionable: boolean }[],
    { roles: string[] },
    unknown,
  ];
  const trouves = roles.filter((r) => simple(r.name) === ROLE);
  const role = trouves[0];
  if (trouves.length !== 1 || !role) throw new Arret(`${trouves.length} rôle s'appelle exactement « ${ROLE} »`);
  const recherche = findChannel(readChannels(salons), GENERAL_KEYS);
  if (!recherche.found) throw new Arret(`${recherche.count} salon s'appelle « général »`);
  const salon = recherche.found;
  const droits = channelPermissions(GUILD_ID, roles, membre.roles, moi.id, salon.permission_overwrites);
  const manquent = missingGeneralPermissions(droits);
  if (manquent.length > 0) throw new Arret(`il manque au robot dans le salon général : ${manquent.join(", ")}`);
  if (!role.mentionable && (droits & MENTIONNER) === 0n) throw new Arret("le robot n'a pas le droit de mentionner ce rôle : personne ne serait prévenu");
  if ((droits & LIRE_LES_ANCIENS) !== 0n) {
    const derniers = (await lire(`/channels/${salon.id}/messages?limit=100`)) as { author: { id: string }; attachments?: unknown; components?: unknown }[];
    if (derniers.some((m) => m.author.id === moi.id && JSON.stringify([m.attachments, m.components]).includes(FICHIER))) throw new Arret("l'annonce est déjà dans le salon général");
  }
  const form = new FormData();
  form.append("payload_json", JSON.stringify(message(role.id)));
  form.append("files[0]", new Blob([gif], { type: "image/gif" }), FICHIER);
  const r = await fetch(`${DISCORD_API}/channels/${salon.id}/messages`, { method: "POST", headers: { authorization: `Bot ${token}`, "user-agent": USER_AGENT }, body: form, signal: AbortSignal.timeout(60_000) });
  const corps = (await r.json().catch(() => ({}))) as { mention_roles?: string[]; code?: number };
  if (!r.ok) throw new Arret(`Discord a refusé l'envoi (${r.status}, code ${corps.code ?? "inconnu"})`);
  return corps.mention_roles?.includes(role.id) ? "annonce postée dans le salon général, le rôle est mentionné" : "annonce postée dans le salon général, mais Discord ne confirme pas la mention du rôle";
}

if (token === "") {
  console.log(JSON.stringify(message("0"), null, 1));
  console.log("Pas de jeton : rien n'est envoyé.");
} else {
  try {
    console.log(`::notice::Boîte à idées : ${await envoyer()}.`);
  } catch (e) {
    console.log(`::error::Boîte à idées : ${e instanceof Arret ? `${e.message}. Rien n'est envoyé.` : "Discord n'a pas répondu comme attendu ; vérifier le salon avant tout nouvel essai."}`);
    process.exitCode = 1;
  }
}
