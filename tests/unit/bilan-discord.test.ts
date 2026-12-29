import { describe, expect, it } from "vitest";
import { BILAN_MESSAGES, bilanCommand, bilanInteraction, bilanMessage, cheminDuGif, dansLOrdre, faireLeBilan, JOURS_DE_SOMMEIL, lignesDuSujet, lireServeur, releve, SUJETS, textesDeLImage, type Serveur } from "../../supabase/functions/code-discord/bilan";
import { BILAN_COMMAND } from "../../supabase/functions/code-discord/definitions";
import type { Deps, DiscordCall } from "../../supabase/functions/code-discord/index";

const GUILDE = "100000000000000001";
const MAINTENANT = 1_798_000_000;
const id = (n: number): string => String(200000000000000000n + BigInt(n));
/** Un numéro de Discord créé il y a `jours` jours. */
const ilYA = (jours: number): string => String((BigInt((MAINTENANT - jours * 86_400) * 1000) - 1_420_070_400_000n) << 22n);
const VOIR = 1n << 10n;
const ECRIRE = 1n << 11n;
const SONNER = 1n << 17n;
const ADMIN = 1n << 3n;

const role = (n: number, name: string, permissions = 0n, plus = {}) => ({ id: id(n), name, permissions: String(permissions), managed: false, ...plus });
const prive = [{ id: GUILDE, type: 0, allow: "0", deny: String(VOIR) }];
const ouvert = [{ id: GUILDE, type: 0, allow: String(VOIR), deny: "0" }];
const muet = [{ id: GUILDE, type: 0, allow: "0", deny: String(ECRIRE) }];
const salon = (n: number, name: string, plus = {}) => ({ id: ilYA(400 + n), type: 0, name, position: n, parent_id: null, permission_overwrites: [], topic: "À quoi il sert", last_message_id: ilYA(1), ...plus });
const guilde = (plus = {}) => ({ id: GUILDE, rules_channel_id: null, verification_level: 2, mfa_level: 1, roles: [{ id: GUILDE, name: "@everyone", permissions: String(VOIR | ECRIRE), managed: false }], ...plus });
const roles = (...r: unknown[]) => ({ roles: [guilde().roles[0], ...r] });
/** Un serveur où rien n'est à redire. */
const PROPRE = [salon(1, "règles", { permission_overwrites: muet }), salon(2, "général")];
const lire = (g: unknown, salons: unknown[]): Serveur => lireServeur(g, salons)!;
const bilan = (g: unknown, salons: unknown[]) => faireLeBilan(lire(g, salons), MAINTENANT);
const titres = (b: ReturnType<typeof bilan>, s: (typeof SUJETS)[number]) => b.points[s].map((p) => p.titre);

describe("le bilan du serveur Discord", () => {
  it("ne trouve rien à redire à un serveur bien rangé", () => {
    const b = bilan(guilde(), PROPRE);
    expect(b.points).toEqual({ securite: [], salons: [], roles: [], arrivee: [] });
    expect([b.salons, b.roles]).toEqual([2, 0]);
  });

  it("refuse une réponse de Discord qui n'a pas la forme attendue", () => {
    expect(lireServeur({ message: "Missing Access" }, PROPRE)).toBeNull();
    expect(lireServeur(guilde(), { message: "Missing Access" })).toBeNull();
  });

  it("sécurité : droits de tout le monde, rôles qui sonnent, robots administrateurs, salons ouverts par erreur", () => {
    const tous = { id: GUILDE, name: "@everyone", permissions: String(VOIR | ECRIRE | SONNER), managed: false };
    expect(titres(bilan(guilde({ roles: [tous] }), PROPRE), "securite")).toEqual(["Tout le monde a trop de droits"]);
    // Un modérateur a le droit de prévenir tout le monde ; un simple rôle, non.
    const b = bilan(guilde({ ...roles(role(1, "Ancien", SONNER), role(2, "Modérateur", SONNER | (1n << 13n)), role(3, "Robot musique", ADMIN, { managed: true })), verification_level: 0, mfa_level: 0 }), [
      ...PROPRE,
      { id: id(50), type: 4, name: "Équipe", position: 9, permission_overwrites: prive },
      salon(3, "réunion", { parent_id: id(50), permission_overwrites: ouvert }),
    ]);
    expect(titres(b, "securite")).toEqual(["Le rôle « Ancien » peut prévenir tout le monde", "Un salon ouvert dans une catégorie privée", "Un robot peut tout faire", "Les modérateurs n'ont pas à prouver que c'est eux", "Aucune vérification des nouveaux"]);
  });

  it("salons : dort au-delà du seuil seulement, jamais un salon où les membres n'écrivent pas", () => {
    const b = bilan(guilde(), [...PROPRE, salon(3, "stratégie", { last_message_id: ilYA(JOURS_DE_SOMMEIL + 1) }), salon(4, "tactique", { last_message_id: ilYA(JOURS_DE_SOMMEIL) }), salon(5, "annonces", { last_message_id: ilYA(300), permission_overwrites: muet }), salon(6, "vide", { last_message_id: null })]);
    expect(b.points.salons.map((p) => p.detail)).toEqual(["Créé il y a 406 jours, jamais un message.", "Dernier message il y a 61 jours."]);
  });

  it("salons : des annonces réservées aux membres ne dorment pas, un salon privé où ils écrivent, si", () => {
    const pour = (allow: bigint) => [...prive, { id: id(1), type: 0, allow: String(allow), deny: String(allow & ECRIRE ? 0n : ECRIRE) }];
    const b = bilan(guilde(roles(role(1, "Membre"))), [...PROPRE, salon(3, "annonces", { permission_overwrites: pour(VOIR), last_message_id: ilYA(90) }), salon(4, "bavardage", { permission_overwrites: pour(VOIR | ECRIRE), last_message_id: ilYA(80) })]);
    expect(b.points.salons.map((p) => p.detail)).toEqual(["Dernier message il y a 80 jours."]);
  });

  it("salons : au-delà de dix qui dorment, un seul point pour les autres", () => {
    const b = bilan(guilde(), [...PROPRE, ...Array.from({ length: 120 }, (_, i) => salon(i + 3, `vieux ${i}`, { last_message_id: ilYA(100) }))]);
    expect(b.points.salons).toHaveLength(11);
    expect(b.points.salons.at(-1)!.titre).toBe("110 autres salons dorment");
  });

  it("salons : la catégorie des tickets, vide quand tout est réglé, n'est pas à retirer", () => {
    expect(bilan(guilde(), [...PROPRE, { id: id(60), type: 4, name: "🎫 Tickets", position: 9, permission_overwrites: prive }]).points.salons).toEqual([]);
  });

  it("salons : même nom malgré les décorations, sans description, catégorie vide", () => {
    const b = bilan(guilde(), [...PROPRE, salon(3, "📸・captures"), salon(4, "Captures", { topic: null }), { id: id(60), type: 4, name: "Vieux", position: 9, permission_overwrites: [] }]);
    expect(titres(b, "salons")).toEqual(["2 salons ont le même nom", "Un salon sans description", "Une catégorie vide"]);
  });

  it("rôles : mêmes droits seulement s'ils en donnent plus que tout le monde", () => {
    const b = bilan(guilde(roles(role(1, "Membre", 1n << 15n), role(2, "Habitué", 1n << 15n), role(3, "Rassemblement"), role(4, "Tournois"), role(5, "nouveau rôle"))), PROPRE);
    expect(titres(b, "roles")).toEqual(["Des rôles donnent exactement les mêmes droits", "Un rôle n'a pas de vrai nom"]);
    expect(b.points.roles[0]!.detail).toBe("« Membre », « Habitué ».");
  });

  it("arrivée : trop de salons, règles trop loin, fermées ou absentes", () => {
    const beaucoup = Array.from({ length: 18 }, (_, i) => salon(i + 1, `salon ${i}`));
    expect(titres(bilan(guilde(), [...beaucoup, salon(30, "règlement", { permission_overwrites: muet })]), "arrivee")).toEqual(["Un nouveau voit 19 salons d'un coup", "Les règles arrivent en 19e position"]);
    expect(titres(bilan(guilde(), [PROPRE[1], salon(1, "règles", { permission_overwrites: prive })]), "arrivee")).toEqual(["Un nouveau ne voit pas les règles"]);
    expect(titres(bilan(guilde(), [PROPRE[1]]), "arrivee")).toEqual(["Aucun salon des règles trouvé"]);
    expect(titres(bilan(guilde(), [PROPRE[0]]), "arrivee")).toEqual(["Un nouveau ne peut écrire nulle part"]);
  });

  it("range les salons comme Discord : hors catégorie, puis par catégorie, les vocaux après les écrits", () => {
    const s = lire(guilde(), [salon(5, "b", { parent_id: id(70) }), { ...salon(1, "vocal", { parent_id: id(70) }), type: 2 }, { id: id(70), type: 4, name: "Cat", position: 0, permission_overwrites: [] }, salon(9, "a")]);
    expect(dansLOrdre(s.salons).map((c) => c.name)).toEqual(["a", "Cat", "b", "vocal"]);
  });

  it("ne montre jamais le pseudo d'un joueur dans le nom d'un ticket", () => {
    const salons = [...PROPRE, salon(3, "🟠・aide-pseudo-secret", { last_message_id: ilYA(200) }), { id: id(80), type: 4, name: "Tickets", position: 9, permission_overwrites: prive }, salon(8, "secret-renommé", { topic: "Ticket de <@1>", last_message_id: ilYA(200) }), salon(4, "pseudo-secret", { parent_id: id(80), last_message_id: ilYA(200) })];
    const s = lire(guilde(), salons);
    const b = faireLeBilan(s, MAINTENANT);
    expect(b.points.salons).toEqual([]);
    const texte = releve(s, b, MAINTENANT);
    expect(texte).not.toContain("secret");
    expect(texte).toContain("Salons des tickets, non détaillés : 3");
  });

  it("nomme les salons dans le relevé, et n'y laisse aucun code de Discord", () => {
    const s = lire(guilde(roles(role(1, "Vieux_rôle", SONNER))), [...PROPRE, salon(3, "stratégie", { last_message_id: ilYA(94) })]);
    const texte = releve(s, faireLeBilan(s, MAINTENANT), MAINTENANT);
    expect(texte).toContain("« stratégie » dort. Dernier message il y a 94 jours.");
    expect(texte).toContain("Le rôle « Vieux_rôle » peut prévenir tout le monde");
    expect(texte).not.toMatch(/<#|\\|\*\*/);
  });
});

describe("le message de /bilan", () => {
  const point = { emoji: "💤", titre: "Un salon dort", detail: "x".repeat(300) };
  const b = { salons: 38, roles: 14, points: { securite: [point, point], salons: Array(120).fill(point), roles: [point], arrivee: [] } };

  it("écrit les chiffres au singulier et au pluriel, à deux chiffres au plus", () => {
    expect(textesDeLImage(b, "resume")).toEqual({ titre: "123 points à voir", verifies: "38 salons et 14 rôles vérifiés", securite: "2", salons: "99", roles: "1", arrivee: "0" });
    expect(textesDeLImage(b, "roles")).toEqual({ nombre: "1", point: "point" });
  });

  it("tient dans les limites de Discord, et ne prévient personne", () => {
    expect(lignesDuSujet(b.points.salons).length).toBeLessThan(4000);
    expect(lignesDuSujet(b.points.salons)).toMatch(/Et \d+ autres, dans le relevé entier\.$/);
    expect(lignesDuSujet([])).toContain("Rien à signaler");
    for (const vue of ["resume", ...SUJETS] as const) {
      const m = bilanMessage(b, vue, true) as { allowed_mentions: unknown; components: { type: number; components?: unknown[] }[] };
      expect(m.allowed_mentions).toEqual({ parse: [] });
      for (const ligne of m.components.filter((c) => c.type === 1)) expect(ligne.components!.length).toBeLessThanOrEqual(5);
    }
  });
});

describe("/bilan, tapée sur Discord", () => {
  const QUI = id(900);
  const interaction = (plus = {}) => ({ guild_id: GUILDE, application_id: id(901), token: "jeton", member: { user: { id: QUI }, permissions: String(ADMIN) }, ...plus });
  function monde(admin: unknown) {
    const envois: { path: string; call: DiscordCall }[] = [];
    const lus: string[] = [];
    const demandes: unknown[] = [];
    const taches: Promise<unknown>[] = [];
    const deps = {
      guildId: GUILDE,
      nowSeconds: () => MAINTENANT,
      rpc: async (nom: string, args: unknown) => (demandes.push([nom, args]), admin),
      discord: async (_: string, path: string) => (lus.push(path), { status: 200, body: path.endsWith("/channels") ? PROPRE : guilde() }),
      webhook: async (_: string, path: string, call: DiscordCall) => (envois.push({ path, call }), { status: 200, body: null }),
      siteImage: async (path: string) => (lus.push(path), null),
      background: (t: Promise<unknown>) => void taches.push(t),
      sleep: async () => undefined,
      log: () => undefined,
    } as unknown as Deps;
    return { deps, envois, lus, demandes, fini: () => Promise.all(taches) };
  }

  it("ne répond qu'à qui la demande, après avoir vérifié son accès", async () => {
    const m = monde({ ok: true, admin: true });
    expect(await bilanCommand(interaction(), m.deps).json()).toEqual({ type: 5, data: { flags: 64 } });
    await m.fini();
    expect(m.demandes).toEqual([["discord_est_admin", { p_discord: QUI }]]);
    expect(m.lus).toContain(cheminDuGif("resume"));
    // L'image ne se lit pas : le bilan part quand même, en texte.
    expect(JSON.stringify(m.envois.at(-1)!.call.body)).toContain("0 point à voir");
  });

  it.each([
    ["un membre, même administrateur sur Discord", { ok: true, admin: false }, BILAN_MESSAGES.forbidden],
    ["le serveur qui ne répond pas", null, BILAN_MESSAGES.down],
    ["une réponse sans accès écrit", { ok: true }, BILAN_MESSAGES.forbidden],
  ])("refuse %s, sans rien lire du serveur, à la commande comme à chaque bouton", async (_, acces, message) => {
    for (const lancer of [
      (d: Deps) => bilanCommand(interaction(), d),
      ...["resume", "releve", ...SUJETS].map((s) => (d: Deps) => bilanInteraction(interaction(), `bilan:${s}`, d)),
    ]) {
      const m = monde(acces);
      lancer(m.deps);
      await m.fini();
      expect(m.lus).toEqual([]);
      expect(m.envois).toHaveLength(1);
      expect(JSON.stringify(m.envois[0]!.call.body)).toContain(message);
      expect(m.envois[0]!.call.files).toBeUndefined();
    }
  });

  it("donne le relevé entier en fichier, et refuse un bouton inconnu ou un autre serveur", async () => {
    const m = monde({ ok: true, admin: true });
    bilanInteraction(interaction(), "bilan:releve", m.deps);
    await m.fini();
    const fichier = m.envois[0]!.call.files![0]!;
    expect(fichier.name).toBe("bilan-complet.txt");
    expect(new TextDecoder().decode(fichier.bytes)).toContain("LES SALONS");
    expect(await bilanInteraction(interaction(), "bilan:autre", m.deps).json()).toMatchObject({ data: { content: BILAN_MESSAGES.stale } });
    expect(await bilanCommand(interaction({ guild_id: id(5) }), m.deps).json()).toMatchObject({ data: { content: BILAN_MESSAGES.wrongPlace } });
  });

  it("n'est montrée par Discord qu'à qui peut gérer le serveur", () => {
    expect(BILAN_COMMAND.default_member_permissions).toBe("32");
  });
});
