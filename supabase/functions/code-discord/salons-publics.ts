/**
 * Quels salons vocaux du Discord du clan sont ouverts à tous : ceux que @everyone peut voir et rejoindre. Partagé par le
 * relevé de la GitHub Action (`src/lib/village/vie-releve.ts`, d'où ce code vient) et par « Qui est en vocal » (`vocaux.ts`) :
 * un membre dans un salon privé n'est jamais montré en vocal.
 */
const estObjet = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** Les permissions de Discord qui font un salon public : le voir et s'y connecter. ADMINISTRATOR les donne toutes. */
export const VOIR_LE_SALON = 1n << 10n;
export const SE_CONNECTER = 1n << 20n;
export const ADMINISTRATEUR = 1n << 3n;
/** Les salons vocaux de Discord : vocal (2) et scène (13) ; une catégorie est de type 4. */
export const TYPES_VOCAUX: readonly number[] = [2, 13];
export const TYPE_CATEGORIE = 4;

/** Un champ de permissions de Discord : un entier écrit en chiffres, dans une chaîne. `null` pour toute autre chose. */
function bitsLus(v: unknown): bigint | null {
  return typeof v === "string" && /^[0-9]{1,20}$/.test(v) ? BigInt(v) : null;
}

/**
 * Les permissions du rôle @everyone au niveau du serveur, d'après `GET /guilds/{serveur}/roles/{serveur}` (« Get Guild
 * Role » : le rôle @everyone porte l'identifiant du serveur). `null` : la réponse n'est pas ce rôle, ou ses permissions ne
 * se lisent pas.
 */
export function permissionsDeTous(role: unknown, guildId: string): bigint | null {
  if (!estObjet(role) || role["id"] !== guildId) return null;
  return bitsLus(role["permissions"]);
}

/**
 * Les permissions de @everyone dans un salon ou une catégorie, dans l'ordre que donne la documentation de Discord
 * (« Permissions », 14 novembre 2026) : celles du rôle au niveau du serveur ; ADMINISTRATOR passe outre tout réglage ;
 * sinon le refus, puis l'accord, que le salon pose pour @everyone (son réglage qui porte l'identifiant du serveur). Les
 * réglages des autres rôles et des membres ne touchent pas @everyone. `null` : un réglage illisible ou en double.
 */
export function permissionsDeTousDansLeSalon(base: bigint, salon: Record<string, unknown>, guildId: string): bigint | null {
  if ((base & ADMINISTRATEUR) === ADMINISTRATEUR) return base | VOIR_LE_SALON | SE_CONNECTER;
  const reglages = salon["permission_overwrites"] ?? [];
  if (!Array.isArray(reglages)) return null;
  const pourTous = reglages.filter((r) => !estObjet(r) || r["id"] === guildId);
  if (pourTous.length === 0) return base;
  const reglage = pourTous[0];
  if (pourTous.length > 1 || !estObjet(reglage)) return null;
  const refus = reglage["deny"] === undefined ? 0n : bitsLus(reglage["deny"]);
  const accord = reglage["allow"] === undefined ? 0n : bitsLus(reglage["allow"]);
  if (refus === null || accord === null) return null;
  return (base & ~refus) | accord;
}

/** @everyone voit-il le salon et peut-il s'y connecter ? */
const ouvertATous = (p: bigint | null): boolean => p !== null && (p & VOIR_LE_SALON) !== 0n && (p & SE_CONNECTER) !== 0n;

/**
 * Les salons vocaux publics du serveur, d'après `GET /guilds/{serveur}/channels` et les permissions du rôle @everyone au
 * niveau du serveur (`permissionsDeTous`) : un salon vocal ou une scène que @everyone peut voir et rejoindre, permissions du
 * serveur puis réglages du salon compris (`permissionsDeTousDansLeSalon`). Discord ne fait pas hériter un salon de sa
 * catégorie (il copie ses réglages tant qu'ils sont « synchronisés ») ; par prudence, un salon rangé dans une catégorie
 * que @everyone ne peut ni voir ni rejoindre, ou dans une catégorie absente de la liste, ne compte pas non plus. Un membre
 * dans un autre salon (privé, de l'encadrement) n'est pas montré « en vocal » sur la place. `null` : la réponse n'est pas
 * une liste de salons, ou les permissions de @everyone manquent. Un salon aux permissions illisibles ne compte pas.
 */
export function salonsVocauxPublics(salons: unknown, guildId: string, base: bigint | null): Set<string> | null {
  if (!Array.isArray(salons) || base === null) return null;
  const parId = new Map<string, Record<string, unknown>>();
  for (const salon of salons) if (estObjet(salon) && typeof salon["id"] === "string") parId.set(salon["id"], salon);
  const publics = new Set<string>();
  for (const [id, salon] of parId) {
    if (!TYPES_VOCAUX.includes(salon["type"] as number) || !ouvertATous(permissionsDeTousDansLeSalon(base, salon, guildId))) continue;
    const parent = salon["parent_id"];
    if (parent !== undefined && parent !== null) {
      const categorie = typeof parent === "string" ? parId.get(parent) : undefined;
      if (!categorie || categorie["type"] !== TYPE_CATEGORIE || !ouvertATous(permissionsDeTousDansLeSalon(base, categorie, guildId))) continue;
    }
    publics.add(id);
  }
  return publics;
}
