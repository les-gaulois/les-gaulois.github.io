/**
 * La bienvenue et le parrain (maquette « Le Discord rangé », validée par le pilote le 1er janvier 2027) : chaque arrivée est
 * saluée dans le salon général, avec sa photo sur l'étendard du clan, et un membre peut l'accueillir. Il gagne 1 000 statères
 * s'ils passent 20 minutes ensemble en vocal dans les 2 heures ; il en perd 500 s'il ne vient pas.
 *
 * Le SQL décide de tout (`20270102000400_parrains.sql`) : qui peut accueillir, les statères, les minutes, la fin. Ce fichier
 * lit Discord, dessine et envoie. Ce qu'il faut dire est une file tenue par la base (`parrain_a_dire`) : un clic en envoie
 * aussitôt, `accueilTic` envoie le reste chaque minute, et un message perdu repart. N'importe d'`index.ts` que des types.
 */
import { MARINE, SOMBRE } from "./atelier/decor.ts";
import { gaulois, photoEnCases } from "./atelier/gens.ts";
import { bienvenue, engagement, ensemble, etat, finDuParrain, type Quelquun } from "./atelier/images.ts";
import { enFrappee, mot, titre } from "./atelier/lettres.ts";
import { Toile, type Dessin } from "./atelier/toile.ts";
import { lirePng } from "./billets.ts";
import { lireTenue } from "./gaulois.ts";
import type { Deps, DiscordReply } from "./index.ts";
import {
  ajouterPourLui,
  bouton,
  direSeul,
  ecrireEnPrive,
  gauloisDe,
  gauloisDUn,
  lien,
  lienDuSalon,
  lireLesLieux,
  lirePanneau,
  listeDe,
  modifier,
  nomDuMembre,
  nomPropre,
  PANNE,
  poster,
  record,
  repondre,
  SNOWFLAKE,
  tropTard,
  type Bloc,
  type Clic,
  type Loose,
  type Page,
} from "./reponses.ts";
import { customIdsOf, JOIN_URL, TICKET_PREFIX, TICKETS_SITE_URL } from "./tickets.ts";

/** Le début du numéro de chaque bouton : `je` et `engage` portent l'arrivée, `oui` et `non` la mission et le nouveau. */
export const PREFIXE = "accueil:";
export const COMPTE_URL = `${TICKETS_SITE_URL}/compte`;
/** Ceux du SQL (`internal.parrain_gain`, `internal.parrain_mise`), tels qu'on les lit. */
const GAIN = `1${String.fromCharCode(0xa0)}000`;
const MISE = "500";

const texte = (v: unknown): string => (typeof v === "string" ? v : "");
const nombre = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
/** « 1 minute », « 20 minutes ». */
const combien = (n: number, unite: string): string => `${n} ${unite}${n > 1 ? "s" : ""}`;
const recu = (r: DiscordReply | null): boolean => r?.status === 200;
/** Un pseudo redit dans une phrase : ni mise en forme, ni lien. */
const ecrit = (nom: string): string => nom.replace(/[\\*_~`|>#\-[\]():/<@]/g, "\\$&");

/* ---------- Les arrivées ---------- */

const ARRIVEE = 7;
/** L'image que l'autre robot met à la place du message de Discord (`markerName`, src/lib/arrivees.ts). */
const IMAGE_D_ARRIVEE = /^arrivee-([0-9]{17,20})-([0-9]{17,20})-[0-9]+-[a-z]+\.png$/;

/** Qui est arrivé, d'après les derniers messages du salon « nouveaux » : le message de Discord, ou l'image qui l'a remplacé. */
export function arriveesDe(messages: unknown): { message: string; joueur: string }[] {
  const vues = new Map<string, string>();
  for (const m of listeDe(messages)) {
    const auteur = record(m["author"]);
    const robot = auteur?.["bot"] === true;
    if (m["type"] === ARRIVEE && !robot) vues.set(texte(m["id"]), texte(auteur?.["id"]));
    if (!robot) continue;
    for (const f of listeDe(m["attachments"])) {
      const lu = IMAGE_D_ARRIVEE.exec(texte(f["filename"]));
      if (lu) vues.set(lu[1]!, lu[2]!);
    }
  }
  return [...vues].filter(([m, j]) => SNOWFLAKE.test(m) && SNOWFLAKE.test(j)).map(([message, joueur]) => ({ message, joueur }));
}

/** Un nom qui est une adresse est une publicité : le robot ne l'écrit pas en grand aux couleurs du clan (`looksLikeLink`, src/lib/arrivees.ts). */
const estUneAdresse = (nom: string): boolean =>
  /https?:|www\.|discord\.gg|discord(?:app)?\.com|\.[a-z]{2,6}\/./i.test(nom.replace(/\s+/g, "")) || /\.(?:com|net|org|xyz|shop|store|top|club|site|online|link|ru)(?![\p{L}\p{N}])/iu.test(nom);

/** Le premier de ses noms que les lettres du robot savent écrire. */
function nomDuNouveau(membre: Loose): string {
  const user = record(membre["user"]);
  const noms = [nomDuMembre(membre), nomPropre(user?.["global_name"]), nomPropre(user?.["username"])];
  return noms.find((n) => /[\p{L}\p{N}]/u.test(enFrappee(n))) ?? noms[0]!;
}

const PHOTO = /^(?:a_)?[0-9a-f]{32}$/;
/** L'adresse de sa photo, en PNG fixe : celle du serveur, sinon celle de son compte. `null` sans photo. */
export function photoDuMembre(guilde: string, joueur: string, membre: Loose): string | null {
  const [ici, partout] = [texte(membre["avatar"]), texte(record(membre["user"])?.["avatar"])];
  if (PHOTO.test(ici)) return `https://cdn.discordapp.com/guilds/${guilde}/users/${joueur}/avatars/${ici}.png?size=128`;
  return PHOTO.test(partout) ? `https://cdn.discordapp.com/avatars/${joueur}/${partout}.png?size=128` : null;
}

/** Sans photo lisible : l'initiale du nom, sur le bleu du clan. */
function initiale(nom: string): Dessin {
  const t = new Toile(72, 72).r(0, 0, 72, 72, MARINE);
  const lettre = mot([...enFrappee(nom)].find((c) => /[\p{L}\p{N}]/u.test(c)) ?? "G", "#ffe07a");
  titre(t, lettre, Math.round(36 - lettre.w * 2.5), 13, 5, SOMBRE, 2);
  return t;
}
async function photoDe(nom: string, adresse: string | null, deps: Deps): Promise<Dessin> {
  const octets = adresse ? await deps.fichierDiscord?.(adresse) : null;
  const image = octets ? await lirePng(octets).catch(() => null) : null;
  return image ? photoEnCases(image) : initiale(nom);
}

/** « Rejoindre le clan » ouvre le formulaire des tickets : son numéro, avec ses réglages, est sur leur panneau. Sans lui, la page du site. */
async function rejoindre(deps: Deps): Promise<Loose> {
  const p = await lirePanneau("tickets", deps);
  const panneau = p ? await deps.discord("GET", `/channels/${p.salon}/messages/${p.message}`) : null;
  const id = customIdsOf(record(panneau?.body)?.["components"]).find((c) => c.startsWith(`${TICKET_PREFIX}ouvrir:recrutement:`));
  return id ? bouton("gris", "Rejoindre le clan", id) : lien("Rejoindre le clan", JOIN_URL);
}

interface Arrivant {
  message: string;
  joueur: string;
  nom: string;
  photo: string | null;
  /** Peut-on encore l'accueillir ? */
  libre: boolean;
}

/** Le message du salon général : qui arrive, et qui l'accueille s'il a trouvé son parrain. */
async function pageDeBienvenue(a: Arrivant, parrain: { joueur: string; nom: string } | null, deps: Deps): Promise<Page> {
  const [photo, rejoint, mien, autres] = await Promise.all([
    photoDe(a.nom, a.photo, deps),
    rejoindre(deps),
    parrain ? gauloisDUn(parrain.joueur, deps) : null,
    parrain ? null : deps.rpc("accueil_gaulois", { p_graine: a.message }),
  ]);
  const clan = listeDe(autres?.["gaulois"]).flatMap((g): Quelquun[] => {
    const tenue = lireTenue(g["tenue"]);
    return tenue ? [{ nom: texte(g["nom"]), gaulois: gaulois(tenue) }] : [];
  });
  const premier = parrain
    ? [bouton("vert", `${parrain.nom} l'accueille`, `${PREFIXE}je:${a.message}`, { gris: true })]
    : a.libre
      ? [bouton("vert", "Je l'accueille", `${PREFIXE}je:${a.message}`)]
      : [];
  return {
    blocs: [
      { texte: `<@${a.joueur}>` },
      {
        image: bienvenue({ nom: a.nom, photo, clan, ...(parrain ? { parrain: { nom: parrain.nom, gaulois: mien } } : {}) }),
        alt: parrain ? `${parrain.nom} l'accueille. La photo de ${a.nom} est sur un étendard, son nom sur le ruban.` : `Bienvenue ${a.nom}. Sa photo est sur un étendard, entre des Gaulois du clan.`,
      },
      { boutons: [...premier, lien("Visiter le site", TICKETS_SITE_URL), rejoint], egaux: true },
    ],
    joueurs: [a.joueur],
  };
}

/** Salue une arrivée, une par passage. `true` : une image a été dessinée. */
async function accueillir(deps: Deps): Promise<boolean> {
  const lieux = await lireLesLieux(deps);
  if (!lieux.general || !lieux.nouveaux) return false;
  const lus = await deps.discord("GET", `/channels/${lieux.nouveaux}/messages?limit=50`);
  if (!recu(lus)) return false;
  const suivante = record((await deps.rpc("arrivees_prendre", { p_arrivees: arriveesDe(lus?.body) }))?.["arrivee"]);
  if (!suivante) return false;
  const [message, joueur] = [texte(suivante["message"]), texte(suivante["joueur"])];
  const m = await deps.discord("GET", `/guilds/${deps.guildId}/members/${joueur}`);
  // Discord n'a pas répondu : la base la redonne dans deux minutes.
  if (!recu(m) && m?.status !== 404) return false;
  const membre = recu(m) ? record(m?.body) : null;
  const nom = membre ? nomDuNouveau(membre) : "";
  // Déjà reparti, un robot ou une publicité : personne à saluer.
  if (!membre || record(membre["user"])?.["bot"] === true || estUneAdresse(nom)) {
    await deps.rpc("arrivee_noter", { p_message: message, p_nom: null, p_photo: null, p_salon: null, p_accueil: null });
    return false;
  }
  const photo = photoDuMembre(deps.guildId, joueur, membre);
  const accueil = await poster(lieux.general, await pageDeBienvenue({ message, joueur, nom, photo, libre: suivante["libre"] !== false }, null, deps), deps);
  if (accueil) await insister("arrivee_noter", { p_message: message, p_nom: nom, p_photo: photo, p_salon: lieux.general, p_accueil: accueil }, deps);
  return true;
}

/** Un message est parti : le dire à la base, deux fois s'il le faut, sinon il repartirait. */
const insister = async (nom: string, args: Loose, deps: Deps): Promise<unknown> => (await deps.rpc(nom, args)) ?? deps.rpc(nom, args);

/* ---------- Les 20 minutes en vocal ---------- */

/** Le salon vocal d'un joueur, ou `null` s'il n'est dans aucun, dans celui des absents, ou le casque coupé. `undefined` : Discord n'a pas pu le dire. */
async function vocalDe(joueur: string, absents: unknown, deps: Deps): Promise<string | null | undefined> {
  const r = await deps.discord("GET", `/guilds/${deps.guildId}/voice-states/${joueur}`);
  const lu = record(r?.body);
  // 404 : il n'est pas en vocal. Sauf 10004, le serveur entier inconnu : une panne.
  if (r?.status === 404 && lu?.["code"] !== 10004) return null;
  if (r?.status !== 200) return undefined;
  const salon = lu?.["channel_id"];
  return typeof salon === "string" && SNOWFLAKE.test(salon) && salon !== absents && lu?.["self_deaf"] !== true ? salon : null;
}

/** Relève les vocaux des missions en cours. Ce qui n'a pas pu se lire n'est pas noté : la base repousse la fin d'autant. */
async function veiller(deps: Deps): Promise<void> {
  const missions = listeDe((await deps.rpc("parrain_en_cours", {}))?.["missions"]);
  if (missions.length === 0) return;
  const serveur = await deps.discord("GET", `/guilds/${deps.guildId}`);
  if (!recu(serveur)) return;
  const absents = record(serveur?.body)?.["afk_channel_id"];
  await Promise.all(
    missions.map(async (m) => {
      const [parrain, nouveau] = await Promise.all([vocalDe(texte(m["parrain"]), absents, deps), vocalDe(texte(m["nouveau"]), absents, deps)]);
      if (parrain === undefined || nouveau === undefined) return;
      let lecture = parrain === null ? "absent" : parrain === nouveau ? "ensemble" : "attente";
      if (nouveau === null) {
        const membre = await deps.discord("GET", `/guilds/${deps.guildId}/members/${texte(m["nouveau"])}`);
        if (membre?.status === 404 && record(membre.body)?.["code"] !== 10004) lecture = "quitte";
      }
      await deps.rpc("parrain_releve", { p_mission: m["id"], p_lecture: lecture, p_salon: parrain });
    }),
  );
}

/* ---------- Ce que le robot dit ---------- */

interface Trace {
  salon: string;
  message: string;
}
const traceDe = (v: unknown): Trace | null => {
  const [salon, message] = [texte(record(v)?.["salon"]), texte(record(v)?.["message"])];
  return SNOWFLAKE.test(salon) && SNOWFLAKE.test(message) ? { salon, message } : null;
};

const image = (dessin: Parameters<typeof etat>[0], alt: string): Bloc => ({ image: etat(dessin), alt });

/** La fin d'une mission, pour le parrain. */
function pageDeFin(e: Loose, parrain: Quelquun, nouveau: Quelquun): Page {
  const nom = ecrit(nouveau.nom);
  const joueurs = [texte(e["parrain"])];
  if (e["etat"] === "reussie")
    return {
      blocs: [
        { image: finDuParrain({ parrain, nouveau, somme: GAIN, perdu: false }), alt: `Bravo ! Les pièces tombent autour de ${parrain.nom} et ${nouveau.nom}. ${GAIN} statères pour ${parrain.nom}.` },
        { texte: `**Mission accomplie !** <@${joueurs[0]}> gagne ${GAIN} statères.` },
      ],
      joueurs,
    };
  if (e["etat"] === "ratee")
    return {
      blocs: [
        { image: finDuParrain({ parrain, nouveau, somme: MISE, perdu: true }), alt: `Trop tard : ${MISE} statères perdus.` },
        { texte: `Les 2 heures sont passées. Un autre membre peut accueillir **${nom}**.` },
      ],
    };
  const libre = image({ titre: "Tu es libre", etat: "Rien perdu", paysage: "p8j", gaulois: parrain.gaulois, teinte: "vert" }, "Tu es libre, rien perdu");
  const non = image({ titre: "Pas cette fois", etat: "Rien perdu", paysage: "p2n", gaulois: parrain.gaulois, teinte: "gris" }, "Pas cette fois, rien perdu");
  const annule = image({ titre: "Parrain", etat: "Annulé", paysage: "p1n", gaulois: parrain.gaulois, teinte: "gris" }, "Parrain : annulé");
  const fins: Readonly<Record<string, readonly [Bloc, string]>> = {
    refus: [non, `${nom} préfère découvrir seul. **Tu ne perds rien.**`],
    sans_reponse: [non, `${nom} n'a pas répondu en 30 minutes. **Tu ne perds rien**, et tu peux accueillir quelqu'un d'autre.`],
    envoi: [annule, `Discord n'a pas transmis ta proposition à ${nom}. **Tu ne perds rien.**`],
    solde: [annule, `${nom} a dit oui, mais tu ne peux plus mettre ${MISE} statères de côté. **Tu ne perds rien.**`],
    absent: [libre, nombre(e["ensemble"]) > 0 ? `${nom} est parti avant la fin. **Tu ne perds rien.**` : `${nom} n'est pas venu. Tu as attendu 10 minutes : **ta mission est finie, tu ne perds rien.**`],
    quitte: [libre, `${nom} a quitté le serveur. **Tu ne perds rien.**`],
    panne: [libre, `Le robot n'a pas pu voir qui était en vocal. **Tu ne perds rien.**`],
  };
  const [dessin, phrase] = fins[texte(e["raison"])] ?? fins["panne"]!;
  return { blocs: [dessin, { texte: phrase }] };
}

/** Envoie un message de la file. `null` : il n'est pas parti, la base le redonnera. Un objet vide : fait, sans message à retenir. */
async function envoyer(e: Loose, deps: Deps): Promise<Trace | Record<string, never> | null> {
  const quoi = texte(e["quoi"]);
  const [general, accueil, vocal] = [texte(e["salon"]), texte(e["accueil"]), texte(e["vocal"])];
  const [idParrain, idNouveau] = [texte(e["parrain"]), texte(e["nouveau"])];
  const dans = async (salon: string, page: Page): Promise<Trace | null> => {
    const message = SNOWFLAKE.test(salon) ? await poster(salon, page, deps) : null;
    return message ? { salon, message } : null;
  };

  if (quoi === "accueil" || quoi === "libre") {
    const c = record(e["accueillant"]);
    const arrivant = { message: texte(e["arrivee"]), joueur: idNouveau, nom: texte(e["nouveau_nom"]), photo: texte(e["photo"]) || null, libre: e["libre"] === true };
    const page = await pageDeBienvenue(arrivant, c ? { joueur: texte(c["joueur"]), nom: texte(c["nom"]) } : null, deps);
    return (await modifier(general, accueil, page, deps)) === "rate" ? null : {};
  }

  const gens = await gauloisDe([idParrain, idNouveau], deps);
  const parrain: Quelquun = { nom: texte(e["parrain_nom"]), gaulois: gens.get(idParrain) ?? null };
  const nouveau: Quelquun = { nom: texte(e["nouveau_nom"]), gaulois: gens.get(idNouveau) ?? null };
  const [p, n] = [ecrit(parrain.nom), ecrit(nouveau.nom)];
  const effacer = (): Promise<unknown> =>
    Promise.all(
      listeDe(e["traces"]).map((v) => {
        const t = traceDe(v);
        return t ? deps.discord("DELETE", `/channels/${t.salon}/messages/${t.message}`) : null;
      }),
    );
  /** Vers créer-ton-vocal, où l'on crée un vocal ou en rejoint un. */
  const versLesVocaux = async (label: string): Promise<Bloc[]> => {
    const { creer } = await lireLesLieux(deps);
    return creer ? [{ boutons: [lien(label, lienDuSalon(deps.guildId, creer))] }] : [];
  };

  switch (quoi) {
    case "question":
      return dans(general, {
        blocs: [
          { image: ensemble({ titre: "Tu viens ?", parrain, nouveau, paysage: "p5j" }), alt: `${parrain.nom} et ${nouveau.nom} : Tu viens ?` },
          { texte: `<@${idNouveau}> bienvenue ! **${p}** veut t'accueillir et jouer avec toi en vocal. Tu es d'accord ?` },
          { boutons: [bouton("vert", "Oui", `${PREFIXE}oui:${String(e["mission"])}:${idNouveau}`), bouton("gris", "Non merci", `${PREFIXE}non:${String(e["mission"])}:${idNouveau}`)], egaux: true },
        ],
        joueurs: [idNouveau],
      });
    case "parti":
      await effacer();
      return dans(general, {
        blocs: [
          image({ titre: "C'est parti", etat: "2 heures", paysage: "p8j", gaulois: parrain.gaulois, teinte: "vert", fete: true }, "C'est parti, 2 heures"),
          { texte: `<@${idParrain}> **${n} a dit oui !** Tu as 2 heures, jusqu'à <t:${nombre(e["fin"])}:t>.` },
          ...(await versLesVocaux("Rejoindre un vocal")),
        ],
        joueurs: [idParrain],
      });
    case "annule":
      return dans(general, {
        blocs: [
          image({ titre: "Parrain", etat: "Annulé", paysage: "p1n", gaulois: parrain.gaulois, teinte: "gris" }, "Parrain : annulé"),
          { texte: `<@${idNouveau}> **${p}** ne peut plus t'accueillir. Un autre membre peut le faire.` },
        ],
        joueurs: [idNouveau],
      });
    case "attente":
      return dans(general, {
        blocs: [
          { image: ensemble({ titre: "On t'attend", parrain, nouveau, paysage: "p8j", attendu: true }), alt: `${parrain.nom} au bord d'un lac. Sur le ruban : On t'attend.` },
          { texte: `<@${idNouveau}> ${p} t'attend en vocal !` },
          { texte: `${p}, attends **10 minutes au plus**. Après, tu es libre.` },
          { boutons: [lien("Rejoindre le vocal", lienDuSalon(deps.guildId, vocal))] },
        ],
        joueurs: [idNouveau],
      });
    case "ensemble":
      // Le robot ne peut pas écrire dans ce vocal : tant pis, les minutes comptent quand même.
      return (await dans(vocal, { blocs: [{ image: ensemble({ titre: "Accueil", parrain, nouveau, paysage: "p8j", minutes: 0 }), alt: `${parrain.nom} et ${nouveau.nom} au bord d'un lac. 0 minute sur 20.` }, { texte: "**C'est parti pour 20 minutes** ensemble en vocal." }] })) ?? {};
    case "moitie": {
      const suivi = traceDe(e["suivi"]);
      const minutes = nombre(e["ensemble"]);
      if (suivi)
        await modifier(suivi.salon, suivi.message, { blocs: [{ image: ensemble({ titre: "Accueil", parrain, nouveau, paysage: "p8j", minutes }), alt: `${parrain.nom} et ${nouveau.nom} au bord d'un lac. ${minutes} minutes sur 20.` }, { texte: `**${minutes} minutes sur 20** ensemble en vocal.` }] }, deps);
      return {};
    }
    case "rappel": {
      const [reste, manque] = [Math.max(1, nombre(e["reste"])), 20 - nombre(e["ensemble"])];
      const page: Page = {
        blocs: [
          image({ titre: "Attention !", etat: combien(reste, "minute"), paysage: "p8n", gaulois: parrain.gaulois, teinte: "rouge" }, `Attention, ${combien(reste, "minute")}`),
          { texte: `<@${idParrain}> **⚠️ Attention !** Il reste ${combien(reste, "minute")}, et il te manque ${combien(manque, "minute")} en vocal avec ${n}. Sinon, tu perds ${MISE} statères.` },
          ...(await versLesVocaux("J'y vais")),
        ],
        joueurs: [idParrain],
      };
      // Ses messages privés sont fermés : il doit le savoir quand même.
      return (await ecrireEnPrive(idParrain, page, deps)) ? {} : dans(general, page);
    }
    case "fin": {
      await effacer();
      const page = pageDeFin(e, parrain, nouveau);
      if (e["etat"] === "reussie") return (await dans(vocal, page)) ?? dans(general, page);
      return (await ecrireEnPrive(idParrain, page, deps)) ? {} : null;
    }
    default:
      return {};
  }
}

/** Envoie ce qui attend, `max` images au plus, d'une mission ou de toutes. */
async function dire(max: number, mission: unknown, deps: Deps): Promise<void> {
  for (const e of listeDe((await deps.rpc("parrain_a_dire", { p_mission: mission, p_max: max }))?.["envois"])) {
    const fait = await envoyer(e, deps).catch((erreur: unknown) => {
      deps.log(`parrain, ${texte(e["quoi"])} : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
      return null;
    });
    if (fait) await insister("parrain_dit", { p_mission: e["mission"], p_quoi: e["quoi"], p_salon: fait["salon"] ?? null, p_message: fait["message"] ?? null }, deps);
  }
}

/** Une fois par minute : les vocaux des missions d'abord, puis une arrivée, puis ce qui reste à dire. Deux images au plus. */
export async function accueilTic(deps: Deps): Promise<void> {
  const essayer = <T>(quoi: string, faire: () => Promise<T>): Promise<T | null> =>
    faire().catch((e: unknown) => {
      deps.log(`accueil, ${quoi} : ${e instanceof Error ? e.message : String(e)}`);
      return null;
    });
  await essayer("vocaux", () => veiller(deps));
  const dessinee = await essayer("arrivées", () => accueillir(deps));
  await essayer("messages", () => dire(dessinee ? 1 : 2, null, deps));
}

/* ---------- Les clics ---------- */

const VIEUX = "Ce bouton ne sert plus.";
const phrase = (t: string): Page => ({ blocs: [{ texte: t }] });

/** Le refus d'accueillir, pour celui qui a cliqué. */
async function pageDeRefus(r: Loose | null, clic: Clic, deps: Deps): Promise<Page> {
  switch (r?.["error"]) {
    case "sans_compte":
      return {
        blocs: [
          image({ titre: "Lie ton compte", etat: "Pas lié", paysage: "p1n", gaulois: await gauloisDUn(clic.joueur, deps), teinte: "rouge" }, "Lie ton compte : pas lié"),
          { texte: `**Pour être parrain, connecte-toi sur le site du clan et crée ton premier Gaulois.** C'est lui qui reçoit tes ${GAIN} statères.` },
          { boutons: [lien("Lier mon compte", COMPTE_URL)] },
        ],
      };
    case "soi_meme":
      return phrase("C'est toi, le nouveau : un autre membre doit t'accueillir.");
    case "deja_toi":
      return phrase("C'est déjà toi qui l'accueilles.");
    case "deja_pris":
      return phrase(texte(r["parrain"]) ? `**${ecrit(texte(r["parrain"]))}** l'accueille déjà.` : "Un autre membre l'accueille déjà.");
    case "deja_en_mission":
      return phrase("Tu accueilles déjà quelqu'un : un seul nouveau à la fois.");
    case "solde_insuffisant":
      return phrase(`Il te manque ${combien(nombre(r["manque"]), "statère")} : il en faut ${MISE} pour t'engager.`);
    case "mode_god":
      return phrase("Ton mode d'essai est en marche : arrête-le sur le site pour accueillir quelqu'un.");
    case "suspended":
      return phrase("Ton compte du site est suspendu : tu ne peux pas être parrain.");
    case "accueil_fini":
      return phrase("Cet accueil est terminé.");
    default:
      return PANNE;
  }
}

/** « Je l'accueille » : ce que le membre gagne et risque, avant de s'engager. */
async function proposer(arrivee: string, clic: Clic, deps: Deps): Promise<Page> {
  const r = await deps.rpc("parrain_proposer", { p_discord: clic.joueur, p_arrivee: arrivee });
  if (r?.["ok"] !== true) return pageDeRefus(r, clic, deps);
  const [nom, manque] = [ecrit(texte(r["nom"])), nombre(r["manque"])];
  return {
    blocs: [
      { image: engagement({ parrain: { nom: clic.nom, gaulois: await gauloisDUn(clic.joueur, deps) }, gain: GAIN, perte: MISE }), alt: `Attention ! Tu réussis : ${GAIN} statères. Tu ne viens pas : ${MISE} perdus` },
      { texte: `**⚠️ Tu prends un engagement.** Si ${nom} dit oui, tu as **2 heures** pour passer 20 minutes en vocal ensemble.` },
      { texte: `Si ${nom} refuse, ne répond pas ou ne vient pas, tu ne perds rien.` },
      ...(manque > 0 ? [{ texte: `**Il te manque ${combien(manque, "statère")}** : il en faut ${MISE} pour t'engager.` }] : []),
      { boutons: [bouton("vert", "Je m'engage", `${PREFIXE}engage:${arrivee}:${texte(r["nouveau"])}`, { gris: manque > 0 }), bouton("gris", "Annuler", `${PREFIXE}annule`)], egaux: true },
    ],
  };
}

async function engager(arrivee: string, nouveau: string, clic: Clic, deps: Deps): Promise<Page> {
  const membre = await deps.discord("GET", `/guilds/${deps.guildId}/members/${nouveau}`);
  if (membre?.status === 404) return phrase("Ce joueur n'est plus sur le serveur.");
  const r = await deps.rpc("parrain_engager", { p_discord: clic.joueur, p_nom: clic.nom, p_arrivee: arrivee });
  if (r?.["ok"] !== true) return pageDeRefus(r, clic, deps);
  await dire(2, r["mission"], deps);
  const nom = ecrit(texte(r["nom"]));
  return phrase(`**C'est noté.** ${nom} a 30 minutes pour répondre : je te préviens.`);
}

/** Un bouton de la bienvenue ou du parrain, aiguillé par `index.ts`. */
export function accueilInteraction(clic: Clic, sentAt: number, deps: Deps): Response {
  const [quoi = "", numero = "", joueur = ""] = clic.id.slice(PREFIXE.length).split(":");
  if (clic.guilde === null || clic.guilde !== deps.guildId) return direSeul(VIEUX);
  if (quoi === "annule")
    return repondre(
      clic,
      "place",
      async () => ({
        blocs: [
          image({ titre: "Parrain", etat: "Annulé", paysage: "p1n", gaulois: await gauloisDUn(clic.joueur, deps), teinte: "gris" }, "Parrain : annulé"),
          { texte: "Rien n'est engagé. Un autre membre peut l'accueillir." },
        ],
      }),
      deps,
    );
  if (quoi === "je" && SNOWFLAKE.test(numero)) return repondre(clic, "seul", () => proposer(numero, clic, deps), deps);
  if (quoi === "engage" && SNOWFLAKE.test(numero) && SNOWFLAKE.test(joueur)) return repondre(clic, "place", async () => (tropTard(sentAt, deps) ? null : engager(numero, joueur, clic, deps)), deps);
  if ((quoi === "oui" || quoi === "non") && /^[1-9][0-9]{0,15}$/.test(numero) && SNOWFLAKE.test(joueur)) {
    if (clic.joueur !== joueur) return direSeul(`Seul <@${joueur}> peut répondre.`);
    const faire = async (): Promise<null> => {
      if (tropTard(sentAt, deps)) return null;
      const r = await deps.rpc("parrain_repondre", { p_mission: Number(numero), p_discord: clic.joueur, p_oui: quoi === "oui" });
      if (r?.["ok"] !== true) await ajouterPourLui(clic, r ? phrase("C'est trop tard pour répondre. Un autre membre peut t'accueillir.") : PANNE, deps);
      // La question s'efface et la suite part : voir la file de la base.
      if (r) await dire(2, Number(numero), deps);
      return null;
    };
    return repondre(clic, "place", faire, deps);
  }
  return direSeul(VIEUX);
}
