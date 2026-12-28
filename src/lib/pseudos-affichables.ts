/**
 * Les pseudos des autres joueurs sur le GIF d'une victoire (demande du pilote, 28 décembre 2026). Dans OpenFront, chacun écrit
 * ce qu'il veut : on y a relevé des injures et des codes néonazis (7 novembre 2026), et le salon des victoires est public. Un
 * pseudo douteux n'est pas écrit du tout, plutôt que masqué : son territoire reste sans nom. Aucun filtre n'arrête tout ; dans
 * le doute, celui-ci retire. Les pseudos ne sont ni gardés ni écrits dans le dépôt ou le journal.
 */
import { z } from "zod";
import { crewName } from "./victoires";

/** Refusés où qu'ils soient dans le pseudo, une fois réduit à ses lettres (`reduire`) : racines longues, sans autre sens. */
const RACINES = [
  // Nazisme, terrorisme, massacres
  "hitler", "hitla", "nazi", "fuhrer", "fuehrer", "himmler", "goebbels", "goering", "heydrich", "mengele", "eichmann", "adolf", "siegheil", "heilh", "swastika", "svastika", "waffen", "gestapo", "holocaust", "holokaust", "auschwitz", "treblinka", "dachau", "zyklon", "judenfrei", "gaschamber", "gazthe", "gasthe", "chambreagaz", "kukluxklan", "whitepower", "whitepride", "whitesupr", "sonnenrad", "hakenkreuz", "totenkopf", "lebensraum", "binladen", "osamabin", "alqaeda", "daesh", "genocid", "epstein", "breivik", "tarrant",
  // Haine
  "negresse", "bamboula", "chinetoque", "kanake", "zigeuner", "чурка", "jewkiller", "lesjuifs", "gazles", "rapekid", "rapeur", "pedobear", "gouine", "ilovekids",
  "nigger", "nigga", "nigg", "bougnoul", "youpin", "youtre", "kike", "faggot", "fagot", "pédale", "tarlouze", "tafiole", "tapette", "enculé", "encule", "tranny", "chink", "gook", "wetback", "raghead", "sandnig", "antisemit", "salejuif", "salearabe", "salenoir", "mortaux", "deathto", "killall", "killjew", "killthejew", "hatejew", "fuckjew", "retard", "mongolien", "cotorep", "zhid", "pidor", "pidar", "хохол", "жид", "пидор", "пидар", "нигер", "гитлер",
  // Injures et sexe
  "fuck", "fvck", "phuk", "shit", "suckmy", "mydick", "dickface", "tagueule", "petitepute", "groscul", "phuck", "bitch", "biatch", "whore", "cunt", "slut", "pussy", "penis", "vagina", "dildo", "blowjob", "handjob", "jizz", "porn", "hentai", "masturb", "orgasm", "ejacul", "molest", "pedophil", "paedophil", "pedofil", "childlover", "motherf", "asshole", "arsehole", "bastard", "dickhead", "bigdick", "bigcock", "cocksuck", "deepthroat", "cumshot", "salope", "salaud", "connard", "connasse", "putain", "filsdep", "niquetam", "niquelap", "wanker", "batard", "encul", "couille", "grossebite", "branl", "suceur", "suceuse", "sucemabite", "violeur", "hurensohn", "fotze", "schlampe", "wichser", "arschloch", "kurwa", "mierda", "maricon", "cabron", "pendejo", "cazzo", "vaffanculo", "stronzo", "puttana", "caralho", "blyat", "хуй", "хуе", "пизд", "блят", "бляд", "ебан", "сука",
  // Se faire du mal
  "killyourself", "killurself", "suicid",
  // Réclame
  "http", "discordgg", "twitchtv",
] as const;

/** Refusés seulement en mot entier : trop courts, ou présents dans de vrais mots (« class », « cocktail », « unique »). */
const MOTS = new Set([
  "ss", "sss", "kkk", "hh", "nsdap", "isis", "reich", "heil", "sieg", "rape", "rapes", "rapeur", "viol", "gas", "jew", "jews", "juif", "juifs", "coon", "spic", "spick", "paki", "pakis", "dyke", "fag", "fags", "homo", "pd", "pds", "tg", "fdp", "ntm", "tmtc", "kys", "ass", "anus", "anal", "cum", "cock", "cocks", "dick", "dicks", "tit", "tits", "boobs", "boob", "sex", "sexe", "sexy", "xxx", "milf", "nude", "nudes", "con", "conne", "cul", "bite", "bites", "chibre", "merde", "shit", "shits", "piss", "twat", "prick", "pedo", "pedos", "paedo", "hamas", "nig", "nigs", "pede", "pedes", "mwe", "negre", "negro", "bicot", "nique", "niquer", "pute", "putes", "puta", "putas", "suka", "cyka", "chatte", "polla", "zizi", "fuk", "raping", "rapist", "wank", "сука",
]);
/** Des nombres codés, lus sur le pseudo tel quel : « 1488 », « 14/88 », « 88 » même collé à un prénom. */
const CODES = /1[\s._/-]*4[\s._/-]*8[\s._/-]*8|6\s*mwe|(^|[^0-9])88([^0-9]|$)/iu;

/** Une adresse, ou une lettre masquée par un signe (« f*ck ») : pas de lecture sûre, pas d'écriture. */
const ADRESSE_OU_MASQUE = /www\.|\.(com|net|org|gg|tv|fr|io|ru|xyz)\b|\p{L}[*#%]+\p{L}/iu;
/** De vrais prénoms et mots où une racine se trouve par hasard. */
const INNOCENTS = /\b(nazim|nazir|nazia|ignazio|adolfo|scunthorpe|shiitake|shitake|mishit\w*|branly|retardataires?|en retard)\b/giu;

/** Les chiffres et signes mis pour des lettres : « h1tl3r ». */
const LETTRES: Readonly<Record<string, string>> = { "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "4": "a", "@": "a", "5": "s", $: "s", "7": "t", "+": "t", "8": "b", "9": "g", "€": "e" };
const sansAccent = (t: string) => t.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const enLettres = (t: string) => [...sansAccent(t)].map((c) => LETTRES[c] ?? c).join("");
/** Les lettres seules, sans espace ni signe. */
const reduire = (t: string) => t.replace(/[^\p{L}]/gu, "");
/** Une lettre répétée n'en fait plus qu'une. */
const serre = (t: string) => t.replace(/(\p{L})\1+/gu, "$1");

const racines = [...new Set(RACINES.map((r) => reduire(sansAccent(r))))];
const racinesSerrees = [...new Set(racines.map(serre))].filter((r) => r.length >= 4);

/** Ce pseudo peut-il être écrit dans un salon public ? Dans le doute, non. */
export function estAffichable(pseudo: string): boolean {
  const nom = pseudo.replace(INNOCENTS, " ");
  if (CODES.test(nom) || ADRESSE_OU_MASQUE.test(nom)) return false;
  // Une écriture que le filtre ne sait pas lire (chinois, arabe, signes imitant des lettres) n'est pas écrite non plus.
  if (/[^\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]/u.test(nom)) return false;
  // Des lettres latines et cyrilliques mêlées servent à tromper un filtre : « hіtler » avec un i ukrainien.
  if (/\p{Script=Latin}/u.test(nom) && /\p{Script=Cyrillic}/u.test(nom)) return false;
  // « l » se lit aussi « i », et un chiffre peut être une lettre ou un vrai chiffre : les deux lectures sont contrôlées.
  for (const lu of [sansAccent(nom), enLettres(nom)]) {
    const mots = lu.split(/[^\p{L}]+/u);
    if (mots.some((m) => MOTS.has(m))) return false;
    // « n i g g e r » : des lettres écrites une à une forment un mot.
    const colle = reduire(lu);
    if (MOTS.has(colle)) return false;
    const i = colle.replace(/l/g, "i");
    if (racines.some((r) => colle.includes(r) || i.includes(r.replace(/l/g, "i")))) return false;
    // « fuuuuck » : une lettre allongée, trois fois ou plus.
    if (/(\p{L})\1\1/u.test(colle) && racinesSerrees.some((r) => serre(colle).includes(r))) return false;
  }
  // « SexyBoy », « BigCock » : les mots collés mais marqués par une majuscule.
  return !nom.split(/[^\p{L}]+|(?<=\p{Ll})(?=\p{Lu})/u).some((m) => MOTS.has(sansAccent(m)));
}

const Joueurs = z.object({ info: z.object({ players: z.array(z.object({ clientID: z.string().nullish(), clanTag: z.string().nullish(), username: z.string().nullish() })) }) });

/** Le pseudo tel que la police l'écrit ; vide si elle n'en sait écrire aucune lettre (un pseudo tout en émojis). */
function ecrivable(pseudo: string, dessinable: (nom: string) => string): string {
  const nom = dessinable(pseudo.replace(/\p{Extended_Pictographic}/gu, (c) => (/\d/.test(c) ? c : "")).trim());
  return /[\p{L}\p{N}]/u.test(nom) ? nom : "";
}

/**
 * Le nom des autres joueurs d'une partie, par identifiant en partie : leur pseudo s'il est affichable, avec leur tag s'il est
 * dans le classement officiel (`officiels`). `nous` : ceux que la victoire nomme déjà. Un tag seul reste quand le pseudo ne
 * passe pas. `dessinable` rend ce que la police sait écrire. Une fiche illisible ne donne aucun nom.
 */
export function nomsDesAutres(fiche: unknown, nous: ReadonlySet<string>, officiels: readonly string[], notreTag: string, dessinable: (nom: string) => string): Map<string, string> {
  const noms = new Map<string, string>();
  const lue = Joueurs.safeParse(fiche);
  if (!lue.success) return noms;
  const connus = new Set(officiels);
  for (const p of lue.data.info.players) {
    if (!p.clientID || nous.has(p.clientID)) continue;
    // Notre tag porté par quelqu'un qui n'est pas un membre vérifié : son pseudo, jamais [GAL].
    const tag = p.clanTag && p.clanTag !== notreTag && connus.has(p.clanTag) ? `[${p.clanTag}]` : "";
    const pseudo = crewName(p.username ?? null);
    const nom = `${tag} ${pseudo && estAffichable(pseudo) ? ecrivable(pseudo, dessinable) : ""}`.trim();
    if (nom) noms.set(p.clientID, nom);
  }
  return noms;
}
