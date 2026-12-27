/**
 * Dessine un exemple de chaque image du robot pour Discord, sans rien envoyer, dans test-results/images-discord/ (ignoré
 * par Git) :
 *   npm run images:apercu
 *   npm run images:apercu -- un/autre/dossier
 * La gazette, l'image de l'accueil, la fiche du premier du clan (et celle du membre à la plus longue série en cours, « 13-fiche-flamme »,
 * si une flamme est allumée) et les nouveautés reprennent les données collectées, vrais
 * pseudos compris : ces images ne se postent pas. Les achats du village (« 18-achats-… ») posent de vrais objets du catalogue sous
 * des noms d'exemple (« Gaulois n° » et un numéro inventé). Les alertes de place et la course du soir posent des chiffres d'exemple (place
 * de départ, points, écarts) sur le vrai classement. Les autres sont des exemples écrits ici, aux pseudos inventés : aucun
 * n'est celui d'un membre. La vignette d'une carte vient du dépôt d'OpenFront, comme au moment d'un envoi : sans réseau,
 * l'image des victoires se dessine sans elle.
 * Les images de bienvenue du serveur ont leur propre aperçu : npm run arrivees:apercu.
 * Chaque image qui nomme des membres est dessinée deux fois : comme avant, puis avec des Gaulois du village (fichier
 * « -gaulois »). Ces Gaulois sont tirés au sort ici, avec une graine fixe, pour l'aperçu seulement : une image envoyée ne
 * montre que le Gaulois qu'un membre a créé lui-même.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clan } from "../config/clan";
import { accueilCard, accueilFacts, accueilRanking } from "../src/lib/accueil-image";
import { activeCard } from "../src/lib/actifs-image";
import { mapReading, rankReading, type PlaceAlert, type PlaceReading } from "../src/lib/alerts";
import { alertCard } from "../src/lib/alerts-image";
import { welcomeCard } from "../src/lib/bienvenue-image";
import { courseCard } from "../src/lib/course-soir-image";
import { loadClanMapFilm, loadHistory, loadLeaderboard, loadMembers, loadMemberWeeks, loadMeta, loadNouveautes, loadRecordsPersonnels, loadSeriesEnCours, loadSessions, loadTerritoryReadings } from "../src/lib/data";
import { ficheCard, ficheFacts } from "../src/lib/fiche-image";
import { flammeAllumee } from "../src/lib/serie-en-cours";
import { TENUE_DE_DEPART, tenueAuHasard } from "../src/lib/gaulois";
import { AUCUN_GAULOIS, type GauloisParJoueur } from "../src/lib/gaulois-joueurs";
import { gazetteEditions } from "../src/lib/gazette";
import { GazetteFonts, gazetteCard, renderGazetteCard, type GazetteCard } from "../src/lib/gazette-image";
import { groupsCard } from "../src/lib/groupes-image";
import { guichetCard } from "../src/lib/guichet-image";
import { panneauCard, rappelCard } from "../src/lib/boosters-discord";
import { rolesCard } from "../src/lib/roles-discord";
import { hierCard } from "../src/lib/hier-image";
import { isHeadline } from "../src/lib/nouveautes";
import { newsCard } from "../src/lib/nouveautes-image";
import { milestoneCard } from "../src/lib/paliers-franchis-image";
import { recordCard } from "../src/lib/records-image";
import { readThumbnail, renderVictoryCard, victoryCard, type Thumbnail } from "../src/lib/victoires-image";
import { NATURES, vignetteDeLAchat, type AnnonceDesAchats, type EmplacementDAchat, type EmplacementDObjet } from "../src/lib/achats-discord";
import { achatsCard, renderAchatsCard } from "../src/lib/achats-image";
import { CARTES } from "../src/lib/village/cartes";
import { BANNIERES } from "../supabase/functions/code-discord/bannieres/index";
import { MODELES } from "../supabase/functions/code-discord/modeles/index";
import { EMPLACEMENTS_OBJETS, OBJETS, ORDRE_RARETES, vignetteDeLObjet } from "../src/lib/gaulois";

const OUT = process.argv[2] ?? join("test-results", "images-discord");
const SITE = clan.links.site;
const TAG = clan.tag;
/** Des pseudos inventés, de toutes les formes que prennent les vrais : espaces, points, chiffres, cyrillique. */
const NAMES = ["Brennos", "Epona la Rapide", "lug_du_nord", "Sucellos", "Taranis.0815", "Belisama", "Иван Петрович", "Capitaine Barbe GOAT.7362", "Cernunnos", "Rosmerta_22", "Ogmios", "Nantosuelta"];
const name = (i: number) => NAMES[i % NAMES.length] ?? "Brennos";

/** Un tirage toujours le même, pour que l'aperçu ne change pas d'un passage à l'autre. */
let graine = 20261114;
const hasard = () => {
  graine = (graine * 1103515245 + 12345) % 2147483648;
  return graine / 2147483648;
};
/** Des Gaulois d'exemple pour ces identifiants : le premier porte la tenue de départ, les autres une tenue tirée au sort. */
const gauloisDe = (ids: readonly string[]): GauloisParJoueur => new Map(ids.map((id, i) => [id, i === 0 ? TENUE_DE_DEPART : tenueAuHasard(hasard)]));
/** Chaque image deux fois : comme avant, puis avec des Gaulois. */
async function saveBoth(file: string, ids: readonly string[], card: (gaulois: GauloisParJoueur) => GazetteCard | null): Promise<void> {
  await save(file, () => card(AUCUN_GAULOIS));
  const gaulois = gauloisDe(ids);
  await save(file.replace(/\.png$/, "-gaulois.png"), () => card(gaulois));
}

const root = process.cwd();
const fonts = new GazetteFonts(root);
const measure = fonts.width;
mkdirSync(OUT, { recursive: true });

async function save(file: string, card: () => GazetteCard | null): Promise<void> {
  try {
    const drawn = card();
    if (!drawn) {
      console.log(`${file} : pas de données, pas d'image.`);
      return;
    }
    writeFileSync(join(OUT, file), await renderGazetteCard(drawn, fonts, root));
    console.log(`${file} : ${drawn.width} × ${drawn.height}`);
  } catch (e) {
    console.log(`${file} : ${e instanceof Error ? e.message : String(e)}`);
  }
}

// Les données collectées.
const members = loadMembers();
const meta = loadMeta();
const edition =
  gazetteEditions({
    sessions: loadSessions(),
    history: loadHistory(),
    territory: loadTerritoryReadings(),
    weekTops: loadMemberWeeks().tops,
    members,
    archiveStart: clan.archiveStart,
    completeThrough: meta.sessions.completeThrough,
  })[0] ?? null;
const leaderboard = loadLeaderboard();
const ranking = rankReading(leaderboard, TAG);
const territory = mapReading(loadClanMapFilm(), TAG);
const alertOf = (reading: PlaceReading | null): PlaceAlert | null => (reading ? { kind: reading.kind, from: reading.rank + 1, reading } : null);

// Deux des trois joueurs du podium ont un Gaulois.
await saveBoth(
  "01-gazette.png",
  (edition?.players ?? []).filter((_, i) => i !== 1).map((p) => p.id),
  (gaulois) => (edition ? gazetteCard(edition, TAG, SITE, measure, gaulois) : null),
);
await save("02-alerte-classement.png", () => {
  const alert = alertOf(ranking);
  return alert ? alertCard(alert, TAG, SITE, measure) : null;
});
await save("03-alerte-carte.png", () => {
  const alert = alertOf(territory);
  return alert ? alertCard(alert, TAG, SITE, measure) : null;
});
await saveBoth("04-paliers.png", ["a", "c", "d"], (gaulois) =>
  milestoneCard(
    [
      { id: "a", username: name(0), tier: 500 },
      { id: "b", username: name(1), tier: 250 },
      { id: "c", username: name(2), tier: 100 },
      { id: "d", username: name(6), tier: 50 },
    ],
    { since: "2026-11-11T21:53:00.000Z", until: "2026-11-12T19:53:00.000Z", players: [] },
    TAG,
    SITE,
    measure,
    gaulois,
  ),
);
// Beaucoup de paliers d'un coup : dix lignes basses, puis les autres en pastilles.
const manyTiers = Array.from({ length: 17 }, (_, i) => ({ id: `p${i}`, username: name(i + 3), tier: [1000, 500, 500, 250, 250, 100, 100, 100, 50, 50, 50, 25, 25, 25, 10, 10, 10][i] ?? 10 }));
await saveBoth(
  "04-paliers-nombreux.png",
  manyTiers.filter((_, i) => i % 3 !== 1).map((p) => p.id),
  (gaulois) => milestoneCard(manyTiers, { since: "2026-11-11T21:53:00.000Z", until: "2026-11-12T19:53:00.000Z", players: [] }, TAG, SITE, measure, gaulois),
);
await save("05-records.png", () =>
  recordCard(
    {
      beaten: [
        { key: "streak", before: 12, after: 13 },
        { key: "bestDay", before: 70, after: 78 },
      ],
      records: {
        streak: { wins: 13, endedAt: "2026-11-12T11:43:41.816Z" },
        bestDay: { date: "2026-10-25", wins: 78, games: 196 },
        biggestGroup: { players: 14, at: "2026-05-30T21:31:26.264Z" },
        mostTeams: { teams: 78, players: 156, at: "2026-09-22T18:14:43.121Z" },
      },
    },
    TAG,
    SITE,
    clan.archiveStart,
    "2026-11-12T11:53:00.000Z",
    measure,
  ),
);
await save("06-hier.png", () =>
  hierCard(
    {
      day: "2026-11-11",
      games: 66,
      wins: 41,
      previous: { day: "2026-11-10", games: 58, wins: 30 },
      streak: 8,
      best: { id: "x", at: "2026-11-11T20:14:00.000Z", won: true, format: "4", gaulois: 13, players: 85, map: "World", seconds: 1520, allies: [], rivals: [] },
    },
    TAG,
    SITE,
    measure,
  ),
);
await saveBoth("07-bienvenue.png", ["b"], (gaulois) =>
  welcomeCard(
    {
      since: "2026-11-11T09:53:00.000Z",
      until: "2026-11-12T09:53:00.000Z",
      named: [
        { id: "a", username: name(3), joinedAt: "2026-11-11T14:03:00.000Z" },
        { id: "b", username: name(4), joinedAt: "2026-11-11T19:40:00.000Z" },
        { id: "c", username: name(5), joinedAt: "2026-11-12T07:12:00.000Z" },
      ],
      anonymous: 2,
    },
    TAG,
    SITE,
    measure,
    gaulois,
  ),
);
await saveBoth("08-plus-actifs.png", ["a", "b", "d"], (gaulois) =>
  activeCard(
    [
      { id: "a", username: name(7), games: 31, wins: 17, place: 1 },
      { id: "b", username: name(8), games: 27, wins: 12, place: 2 },
      { id: "c", username: name(9), games: 24, wins: 15, place: 3 },
      { id: "d", username: name(10), games: 20, wins: 9, place: 4 },
      { id: "e", username: name(11), games: 18, wins: 11, place: 5 },
    ],
    { since: "2026-11-11T13:54:00.000Z", until: "2026-11-12T13:53:00.000Z" },
    TAG,
    SITE,
    measure,
    gaulois,
  ),
);
await save("09-nouveautes.png", () => {
  const entries = loadNouveautes().filter(isHeadline).slice(0, 6);
  return entries.length > 0 ? newsCard(entries, SITE, measure) : null;
});
await save("10-course-du-soir.png", () =>
  ranking
    ? courseCard(
        {
          reading: ranking,
          points: { since: "2026-11-11T19:00:00.000Z", until: "2026-11-12T19:00:00.000Z", total: { games: 66, points: 71.58 }, group: { games: 48, points: 69.41 }, solo: { games: 18, points: 2.17 } },
          changes: { score: 2.25, above: -25.1, below: 12.3 },
        },
        TAG,
        SITE,
        measure,
      )
    : null,
);
const duo = (a: number, b: number, wins: number, games: number) => ({ a: { id: `m${a}`, name: name(a) }, b: { id: `m${b}`, name: name(b) }, wins, games });
await saveBoth("11-jouer-ensemble.png", ["m0", "m1", "m4"], (gaulois) =>
  groupsCard(
    {
      monday: "2026-11-02",
      games: 412,
      groupGames: 251,
      points: 200,
      groupPoints: 194,
      perGame: { "1": 0.04, "2": 0.31, "3": 0.72, "4": 1.86 },
      duos: [duo(0, 1, 12, 15), duo(0, 3, 9, 14), duo(1, 4, 9, 10)],
    },
    TAG,
    SITE,
    measure,
    gaulois,
  ),
);
// La flamme de série et l'emblème de niveau, comme au build : la série en cours de chacun, lue dans .cache/member-games/.
const series = loadSeriesEnCours();
const records = loadRecordsPersonnels();
const ficheDe = (member: NonNullable<typeof members>["members"][number] | null) => (gaulois: GauloisParJoueur) => {
  const facts = members && member?.publicId ? ficheFacts(members.members, member, series.get(member.publicId) ?? null, records.get(member.publicId) ?? null) : null;
  return members && facts ? ficheCard(facts, TAG, SITE, members.fetchedAt, measure, gaulois) : null;
};
const firstMember = members?.members.find((member) => member.publicId && ficheFacts(members.members, member)?.rank === 1) ?? null;
await saveBoth("13-fiche.png", firstMember?.publicId ? [firstMember.publicId] : [], ficheDe(firstMember));
// Le membre à la plus longue série en cours, s'il a une flamme : la flamme, et son emblème s'il montre son niveau.
const enFeu = (members?.members ?? [])
  .filter((m) => m.publicId && m.username && flammeAllumee(series.get(m.publicId) ?? null))
  .sort((a, b) => (series.get(b.publicId!)?.victoires ?? 0) - (series.get(a.publicId!)?.victoires ?? 0))[0];
if (enFeu?.publicId) await saveBoth("13-fiche-flamme.png", [enFeu.publicId], ficheDe(enFeu));
else console.log("13-fiche-flamme.png : aucune flamme allumée, pas d'image.");
// Le membre dont la flamme est dorée (record personnel battu), s'il y en a un.
const enOr = (members?.members ?? []).find((m) => m.publicId && m.username && records.get(m.publicId)?.doree);
if (enOr?.publicId) await saveBoth("13-fiche-flamme-doree.png", [enOr.publicId], ficheDe(enOr));
else console.log("13-fiche-flamme-doree.png : aucune flamme dorée, pas d'image.");
await saveBoth(
  "14-accueil.png",
  (edition?.players ?? []).map((p) => p.id),
  (gaulois) => {
    const facts = accueilFacts(accueilRanking(leaderboard, TAG), edition);
    return facts ? accueilCard(facts, TAG, clan.name, clan.tagline, SITE, measure, gaulois) : null;
  },
);
// Le guichet des tickets, que pose /tickets : il ne lit aucune donnée.
await save("15-guichet-tickets.png", () => guichetCard(SITE, measure));
// Le panneau des rôles, que pose /roles : il ne lit aucune donnée non plus.
await save("16-panneau-roles.png", () => rolesCard(SITE, measure));
// Le panneau des boosters de loterie et deux fonds du message privé du lundi (sans le Gaulois, que pose la fonction).
await save("16-boosters-panneau.png", () => panneauCard(measure));
await save("16-boosters-rappel-3.png", () => rappelCard(3, measure));
await save("16-boosters-rappel-pass.png", () => rappelCard(0, measure));

// La victoire, avec la vignette de la carte si elle se lit.
const victory = {
  id: "apercu",
  start: "2026-11-12T17:04:58.000Z",
  map: "Four Islands",
  seconds: 943,
  format: "4",
  gaulois: 9,
  players: 23,
  points: 1.81,
  crew: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: `v${i}`, name: name(i) })),
  unnamed: 1,
  outsiders: 0,
  // Deux clans en face, pris dans la liste officielle pour l'exemple.
  rivals: (leaderboard?.clans ?? []).map((c) => c.clanTag).filter((t) => t !== TAG).slice(0, 2),
};
let thumbnail: Thumbnail | null = null;
try {
  thumbnail = await readThumbnail(victory.map, fetch);
} catch (e) {
  console.log(`Vignette illisible (${e instanceof Error ? e.message : String(e)}) : la victoire se dessine sans elle.`);
}
const ids = (count: number) => Array.from({ length: count }, (_, i) => `v${i}`);
const crewOf = (count: number) => ids(count).map((id, i) => ({ id, name: name(i) }));
// La victoire comme avant ; avec un Gaulois sur deux ; à trois, dont deux Gaulois ; à vingt-quatre sur plusieurs lignes, tous avec leur Gaulois.
const victories: [string, typeof victory, GauloisParJoueur][] = [
  ["12-victoire.png", victory, AUCUN_GAULOIS],
  ["12-victoire-gaulois.png", victory, gauloisDe(ids(8).filter((_, i) => i % 2 === 0))],
  ["12-victoire-peu.png", { ...victory, gaulois: 3, crew: crewOf(3), unnamed: 0 }, AUCUN_GAULOIS],
  ["12-victoire-peu-gaulois.png", { ...victory, gaulois: 3, crew: crewOf(3), unnamed: 0 }, gauloisDe(["v0", "v2"])],
  ["12-victoire-beaucoup.png", { ...victory, gaulois: 24, players: 60, crew: crewOf(24), unnamed: 0 }, AUCUN_GAULOIS],
  ["12-victoire-beaucoup-gaulois.png", { ...victory, gaulois: 24, players: 60, crew: crewOf(24), unnamed: 0 }, gauloisDe(ids(24))],
];
for (const [file, example, gaulois] of victories) {
  try {
    const card = victoryCard(example, TAG, SITE, measure, thumbnail, undefined, gaulois);
    writeFileSync(join(OUT, file), await renderVictoryCard(card, fonts, root, thumbnail));
    console.log(`${file} : ${card.width} × ${card.height}`);
  } catch (e) {
    console.log(`${file} : ${e instanceof Error ? e.message : String(e)}`);
  }
}
// Les achats du village : de vrais objets du catalogue, sous des noms d'exemple (« Gaulois n° » et un numéro inventé).
const payants = EMPLACEMENTS_OBJETS.flatMap((emplacement) =>
  Object.entries(OBJETS[emplacement])
    .filter(([, o]) => !o.gratuit && o.rarete)
    .map(([objet, o]) => ({ emplacement: emplacement as EmplacementDObjet, objet, rarete: o.rarete, nom: o.nom, taille: vignetteDeLObjet(emplacement, objet) })),
);
const plusHaut = payants.reduce((a, b) => ((b.taille?.hauteur ?? 0) > (a.taille?.hauteur ?? 0) ? b : a));
const plusLarge = payants.reduce((a, b) => ((b.taille?.largeur ?? 0) > (a.taille?.largeur ?? 0) ? b : a));
const plusLong = payants.reduce((a, b) => (b.nom.length > a.nom.length ? b : a));
const parRarete = ORDRE_RARETES.map((r) => payants.find((p) => p.rarete === r)!);
// Les noms Discord d'exemple sont inventés, au format d'un nom d'utilisateur (minuscules, « _ », « . ») ; le premier porte en
// plus un émoji, que l'image retire, pour essayer ce cas.
const exempleAchats = (nom: string, objets: readonly { emplacement: EmplacementDAchat; objet: string }[], discord: string | null = null): AnnonceDesAchats => ({
  nom,
  discord,
  achats: objets.map((p, i) => ({ id: 1 + i, nature: NATURES[i % NATURES.length]!, emplacement: p.emplacement, objet: p.objet, compte: 1, nom, discord, le: new Date(Date.parse("2026-11-14T20:05:00.000Z") + i * 720_000).toISOString() })),
});
const achatsExemples: [string, AnnonceDesAchats][] = [
  ["18-achats-1-legendaire.png", exempleAchats("Gaulois n° 12", [parRarete[4]!], `sanglier_rieur${String.fromCodePoint(0x1f417)}`)],
  ["18-achats-1-plus-haut.png", exempleAchats("Gaulois n° 12", [plusHaut], "menhir_du_nord")],
  ["18-achats-1-plus-large.png", exempleAchats("Gaulois n° 12", [plusLarge])],
  ["18-achats-2.png", exempleAchats("Gaulois n° 31", [parRarete[3]!, parRarete[1]!], "druide.des.bois")],
  ["18-achats-3.png", exempleAchats("Gaulois n° 31", [plusLong, parRarete[2]!, plusHaut], "le_grand_chef_barbu_des_marais")],
  ["18-achats-4.png", exempleAchats("Gaulois n° 7", [parRarete[0]!, parRarete[2]!, parRarete[4]!, plusLarge], "sanglier_rieur")],
  ["18-achats-1-familier.png", exempleAchats("Gaulois n° 7", [{ emplacement: "familier", objet: "paon-blanc-en-roue" }], "sanglier_rieur")],
  ["18-achats-1-banniere.png", exempleAchats("Gaulois n° 7", [{ emplacement: "banniere", objet: BANNIERES[0]!.id }], "sanglier_rieur")],
  ["18-achats-1-gaulois-unique.png", exempleAchats("Gaulois n° 7", [{ emplacement: "modele", objet: MODELES[0]!.id }], "sanglier_rieur")],
  ["18-achats-1-finition.png", exempleAchats("Gaulois n° 7", [{ emplacement: "carte", objet: CARTES[0]!.id }], "sanglier_rieur")],
  ["18-achats-2-bannieres.png", exempleAchats("Gaulois n° 7", [{ emplacement: "banniere", objet: BANNIERES[12]!.id }, { emplacement: "banniere", objet: BANNIERES[25]!.id }], "sanglier_rieur")],
  ["18-achats-4-sortes.png", exempleAchats("Gaulois n° 7", [{ emplacement: "banniere", objet: BANNIERES[3]!.id }, { emplacement: "modele", objet: MODELES[4]!.id }, { emplacement: "carte", objet: CARTES[20]!.id }, { emplacement: "familier", objet: "souris-des-greniers" }], "sanglier_rieur")],
];
for (const [file, annonce] of achatsExemples) {
  try {
    const card = achatsCard(annonce, annonce.achats.map((a) => vignetteDeLAchat(a)), SITE, measure, (char) => fonts.draws(char, "strong"));
    writeFileSync(join(OUT, file), await renderAchatsCard(card, fonts, root));
    console.log(`${file} : ${card.width} × ${card.height}, ${annonce.achats.map((a) => a.objet).join(", ")} à ${card.dessins.map((d) => d.echelle).join(", ")} pixels par case`);
  } catch (e) {
    console.log(`${file} : ${e instanceof Error ? e.message : String(e)}`);
  }
}
// Les affiches des Gaulois : la flamme (image et GIF), le bout du pass, le podium de la loterie (image et GIF). Noms
// d'exemple, tenues tirées au sort, bannières du catalogue.
{
  const { afficheDeLaFlamme, afficheDuPass, loterieDeLImage } = await import("../src/lib/affiches-discord");
  const { renderAffiche, renderAfficheGif, renderLoterie, renderLoterieGif } = await import("../src/lib/affiches-image");
  const { BANNIERES } = await import("../supabase/functions/code-discord/bannieres/index");
  const banniere = (i: number) => BANNIERES[(i * 7 + 3) % BANNIERES.length]!.id;
  const le = "2026-12-20T21:14:00.000Z";
  const flamme = afficheDeLaFlamme({ id: "a", username: name(2), victoires: 5, palier: 5, allumage: true, le, depuis: le }, TAG, tenueAuHasard(hasard), banniere(1));
  const grande = afficheDeLaFlamme({ id: "b", username: name(7), victoires: 20, palier: 20, allumage: false, le, depuis: le }, TAG, null, null);
  const pass = afficheDuPass({ ref: "pass/saison-1/7", le, saison: "Saison 1", paliers: 30, emplacement: "tete", objet: "couronne-solstice", nom: "@" + name(1), tenue: tenueAuHasard(hasard), banniere: banniere(2) });
  const loterie = loterieDeLImage({
    ref: "loterie/2026-12-22",
    tireLe: "2026-12-22T20:30:00.000Z",
    gagnants: [
      { rang: 1, gain: 3000, boosters: 5, nom: name(0), tenue: tenueAuHasard(hasard), banniere: banniere(3) },
      { rang: 2, gain: 1500, boosters: 2, nom: "@" + name(1), tenue: tenueAuHasard(hasard), banniere: banniere(4) },
      { rang: 3, gain: 750, boosters: 6, nom: name(7), tenue: tenueAuHasard(hasard), banniere: null },
    ],
  });
  const affiches: [string, () => Promise<Buffer>][] = [
    ["19-flamme.png", () => renderAffiche(flamme, SITE, fonts, root)],
    ["19-flamme.gif", () => renderAfficheGif(flamme, SITE, fonts, root)],
    ["19-flamme-sans-gaulois.png", () => renderAffiche(grande, SITE, fonts, root)],
    ["20-pass.png", () => renderAffiche(pass, SITE, fonts, root)],
    ["21-loterie.png", () => renderLoterie(loterie, SITE, fonts, root)],
    ["21-loterie.gif", () => renderLoterieGif(loterie, SITE, fonts, root)],
  ];
  for (const [file, dessiner] of affiches) {
    try {
      const image = await dessiner();
      writeFileSync(join(OUT, file), image);
      console.log(`${file} : ${Math.round(image.length / 1024)} ko`);
    } catch (e) {
      console.log(`${file} : ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
console.log(`Images dans ${OUT}`);
