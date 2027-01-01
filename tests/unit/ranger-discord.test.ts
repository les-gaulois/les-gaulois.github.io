import { describe, expect, it } from "vitest";
import { lireServeur, type Serveur } from "../../supabase/functions/code-discord/bilan";
import { RANGER_COMMAND } from "../../supabase/functions/code-discord/definitions";
import { detailDuPlan, lireAvant, RANGER_MESSAGES, rangerCommand, rangerInteraction, resumeDuPlan } from "../../supabase/functions/code-discord/ranger";
import { faireLePlan, photo, PLAN } from "../../supabase/functions/code-discord/rangement";
import { channelPermissions } from "../../supabase/functions/code-discord/tickets";
import { etatDes, fauxDiscord, guilde, GUILDE, id, interaction, JOUEUR, ROBOTS, ROLES, salonsDuClan, VOIR, type FauxSalon } from "./ranger-banc";

const lire = (salons: unknown[], g: unknown = guilde()): Serveur => lireServeur(g, salons)!;
const voit = (s: Serveur, salon: string, roles: readonly string[]): boolean => (channelPermissions(s.id, s.roles, roles, "", s.salons.find((c) => c.id === salon)!.overwrites) & VOIR) !== 0n;

/** La base, en mémoire : les vraies fonctions SQL sont essayées dans ranger-serveur.test.ts. */
function fausseBase(admin = true, commencer = true, noter = true) {
  const base = { avant: null as null | { salons: Record<string, unknown>; positions: Record<string, unknown> }, crees: {} as Record<string, unknown>, fins: [] as unknown[] };
  const rpc = async (nom: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    if (nom === "ranger_etat") return { ok: true, admin, a_remettre: base.avant !== null, en_cours: false };
    if (nom === "ranger_commencer") {
      if (!commencer) return null;
      const neuf = structuredClone(args["p_avant"]) as NonNullable<typeof base.avant>;
      base.avant = { salons: { ...neuf.salons, ...base.avant?.salons }, positions: { ...neuf.positions, ...base.avant?.positions } };
    } else if (nom === "ranger_noter") {
      if (!noter) return null;
      Object.assign(base.crees, args["p_crees"]);
    }
    else if (nom === "ranger_reprendre") return base.avant === null ? { ok: false, error: "rien" } : { ok: true, avant: structuredClone(base.avant), crees: { ...base.crees } };
    else if (nom === "ranger_finir") {
      base.fins.push([args["p_remis"], args["p_salons"]]);
      if (args["p_remis"] === true) Object.assign(base, { avant: null, crees: {} });
    }
    return { ok: true };
  };
  return { base, rpc };
}

describe("le plan de /ranger", () => {
  const plan = faireLePlan(lire(salonsDuClan()));
  const nomDe = (numero: string): string => salonsDuClan().find((c) => c.id === numero)!.name;
  const dans = (lieu: string): string[] => plan.changements.filter((c) => c.lieu === lieu && c.vers).map((c) => nomDe(c.id));

  it("met chaque salon où la maquette le dit", () => {
    expect(dans("clan")).toEqual(["・「📋」gal-rapport", "🏅〃tracker-victoire", "🏆〃classements-points", "・「🛖」village-des-gaulois", "・「💲」marché-des-gaulois"]);
    expect(dans("archives")).toEqual(["・「🎉」giveaway", "・「🎟️」boosters", "👾〃duel-gaulois", "info-pixel-map", "modérateur", "dév", "historique", "Membres [GAL] : 731"]);
    expect([plan.manques, plan.doubles]).toEqual([[], []]);
    expect(plan.creer.map((c) => c.nom)).toEqual(["🛖 → Le clan", "📦 → Archives"]);
  });

  it("ne touche ni aux tickets, ni aux logs, ni à ce que doit remplacer une fonction à venir", () => {
    const touches = new Set(plan.changements.map((c) => nomDe(c.id)));
    for (const nom of ["🟠・aide-pseudo-secret", "ticket-pseudo-secret", "logs-tickets", "logs-all", "rôles", "🔊│Vocal Duo", "🔊│Vocal EVENT", "➕ Créer ton vocal", "annonce-opl", "commandes-staff", "💬〃général"]) expect(touches.has(nom), nom).toBe(false);
  });

  it("compte ce que voient un visiteur et un membre", () => {
    expect(plan.comptes).toEqual({ avant: { nouveau: 28, membre: 30 }, apres: { nouveau: 18, membre: 26 } });
  });

  it("laisse deux salons du même nom où ils sont, et le dit", () => {
    const salons = salonsDuClan().map((c) => (c.name === "chat-staff" ? { ...c, name: "média" } : c));
    salons.find((c) => c.name.endsWith("〃média"))!.parent_id = null;
    const double = faireLePlan(lire(salons));
    expect(double.doubles).toHaveLength(1);
    expect(double.changements.some((c) => /média$/.test(c.avant.nom))).toBe(false);
    expect(resumeDuPlan(double)).toContain("aucun des deux ne bouge");
  });

  it("ne range rien dans une catégorie qui n'existe pas, et le dit", () => {
    const sans = faireLePlan(lire(salonsDuClan().map((c) => (c.name === "💬 → Textuel" ? { ...c, name: "Discussions" } : c))));
    expect(sans.manques).toEqual(["La catégorie « Textuel », absente ou en double : ses salons ne bougent pas"]);
    expect(sans.changements.some((c) => c.lieu === "textuel")).toBe(false);
  });

  it("sans le rôle des membres ni salon modèle, ne cache aucun salon", () => {
    const g = guilde();
    const sans = faireLePlan(lire(salonsDuClan().filter((c) => !c.name.endsWith("général-gal")), { ...g, roles: g.roles.filter((r) => r.id !== ROLES.membre) }));
    expect(sans.changements.some((c) => c.cache)).toBe(false);
    expect(sans.manques.join()).toContain("Membres [GAL]");
  });

  it("garde une photo que « Tout remettre » sait relire", () => {
    const s = lire(salonsDuClan());
    const relue = lireAvant(JSON.parse(JSON.stringify(photo(s, plan))))!;
    expect([...relue.salons.keys()].sort()).toEqual(plan.changements.map((c) => c.id).sort());
    expect(relue.positions.size).toBe(s.salons.length);
    for (const faux of [null, {}, { salons: {}, positions: null }, { salons: { autre: {} }, positions: {} }]) expect(lireAvant(faux)).toBeNull();
  });

  it("nomme chaque salon une seule fois", () => {
    const cles = PLAN.flatMap((p) => p.cles);
    expect(new Set(cles).size).toBe(cles.length);
  });
});

describe("/ranger, tapée sur Discord", () => {
  const taper = async (m: ReturnType<typeof fauxDiscord>, bouton?: string): Promise<void> => {
    if (bouton === undefined) rangerCommand(interaction(), m.deps);
    else rangerInteraction(interaction(), `ranger:${bouton}`, m.deps);
    await m.fini();
  };

  it("montre le plan sans rien changer", async () => {
    const m = fauxDiscord(fausseBase().rpc);
    expect(await rangerCommand(interaction(), m.deps).json()).toEqual({ type: 5, data: { flags: 64 } });
    await m.fini();
    expect(m.dernier()).toContain("8 salons partent aux archives");
    expect(m.dernier()).toContain("Un visiteur verra 18 salons au lieu de 28, un membre 26 au lieu de 30.");
    await taper(m, "detail");
    expect(m.dernier()).toContain("village-des-gaulois devient mon-gaulois");
    expect(m.dernier()).not.toContain("secret");
    expect(m.ecrits).toEqual([]);
    expect(etatDes(m.salons())).toEqual(etatDes(salonsDuClan()));
  });

  it("range, puis remet tout exactement comme avant", async () => {
    const { base, rpc } = fausseBase();
    const m = fauxDiscord(rpc);
    await taper(m, "faire");
    const parent = (nom: string): string | undefined => m.salons().find((c) => c.id === m.salon(nom).parent_id)?.name;
    expect(parent("mon-gaulois")).toBe("🛖 → Le clan");
    expect(parent("classement")).toBe("🛖 → Le clan");
    expect(parent("historique")).toBe("📦 → Archives");
    expect(m.salons().filter((c) => c.type === 4).sort((a, b) => a.position - b.position).map((c) => c.name)).toEqual(["🌐 → Informations", "🛖 → Le clan", "💬 → Textuel", "opl", "🔊 → Vocal", "🔒 → staff", "🎫→Tickets", "📂 → logs", "📦 → Archives"]);
    expect(m.ecrits.some((e) => e.methode === "DELETE")).toBe(false);
    expect(m.dernier()).toContain("Le serveur est rangé");
    expect(m.dernier()).toContain("/boosters dans mon-gaulois");

    await taper(m);
    expect(m.dernier()).toContain("Le serveur est rangé");

    await taper(m, "remettre");
    expect(m.dernier()).toContain("Tout est remis comme avant");
    expect(etatDes(m.salons())).toEqual(etatDes(salonsDuClan()));
    expect(base.fins.map((f) => (f as unknown[])[0])).toEqual([false, true]);
  });

  // Le robot perd « Administrateur » après le rangement : seuls les réglages des salons comptent alors, pour tous les robots.
  const sansAdministrateur = () => {
    const g = guilde(false);
    return { ...g, roles: g.roles.map((r) => (r.id === ROLES.draftbot ? { ...r, permissions: "0" } : r)) };
  };
  /** Chaque rôle, seul puis avec celui des membres, et avec « Muet » en plus : ce qu'il voit après, il le voyait avant. */
  const rienNeSOuvre = (avant: Serveur, apres: Serveur): void => {
    const seuls = [[], ...avant.roles.filter((r) => r.id !== GUILDE && r.id !== ROLES.fondateur).map((r) => [r.id])];
    const groupes = seuls.flatMap((r) => [r, [ROLES.membre, ...r], [ROLES.membre, ROLES.muet, ...r]]);
    for (const c of avant.salons) {
      for (const siens of groupes) {
        // L'équipe lit les archives avec le rôle des membres : un salon de membres y devient un salon de l'équipe.
        if (siens.length === 1 && (siens[0] === ROLES.staff || siens[0] === ROLES.moderateur)) continue;
        if (voit(apres, c.id, siens)) expect(voit(avant, c.id, siens), `${c.name} pour ${siens.join(" + ")}`).toBe(true);
      }
    }
  };

  it("n'ouvre aucun salon à qui ne le voyait pas, et n'en ferme aucun à un robot, archives comprises", async () => {
    const avant = lire(salonsDuClan(), sansAdministrateur());
    const m = fauxDiscord(fausseBase().rpc);
    await taper(m, "faire");
    const apres = lire(m.salons(), sansAdministrateur());
    rienNeSOuvre(avant, apres);
    for (const c of avant.salons) for (const robot of ROBOTS) expect(voit(apres, c.id, [robot]), `${c.name} pour le robot ${robot}`).toBe(voit(avant, c.id, [robot]));
    for (const nom of ["mon-gaulois", "marché", "nouveaux", "média", "route-de-l-infini", "commandes", "afk +15m"]) {
      expect(voit(apres, m.salon(nom).id, [ROLES.membre]), nom).toBe(true);
      // Ni un visiteur, ni quelqu'un qui booste le serveur sans être du clan.
      for (const roles of [[], [ROLES.boosteur]]) expect(voit(apres, m.salon(nom).id, roles), nom).toBe(false);
    }
    for (const nom of ["giveaway", "boosters", "duel-gaulois", "Membres [GAL] : 731"]) {
      expect(voit(apres, m.salon(nom).id, [ROLES.membre]), nom).toBe(false);
      expect(voit(apres, m.salon(nom).id, [ROLES.membre, ROLES.staff]), nom).toBe(true);
    }
    expect(voit(apres, m.salon("dév").id, [ROLES.membre, ROLES.staff])).toBe(false);
    // Un accès donné en propre à quelqu'un, robot ou joueur, survit à l'archivage.
    expect(m.salon("boosters").permission_overwrites).toContainEqual({ id: JOUEUR, type: 1, allow: String(VOIR), deny: "0" });
  });

  it("ne dit pas qu'un salon a été ajouté quand c'est Discord qui refuse d'en ressortir un", async () => {
    let bloque = "";
    const m = fauxDiscord(fausseBase().rpc, { refuser: (methode, chemin) => (methode === "PATCH" && bloque !== "" && chemin === `/channels/${bloque}` ? 403 : undefined) });
    await taper(m, "faire");
    bloque = m.salon("marché").id;
    await taper(m, "remettre");
    expect(m.dernier()).toContain("Discord a refusé : marché");
    expect(m.dernier()).not.toContain("reste :");
  });

  it("ne rend pas à un membre puni le salon qu'un rôle lui ferme, et le dit", async () => {
    const punir = (salons: FauxSalon[]): void => {
      for (const c of salons) if (/média|giveaway|village-des-gaulois/.test(c.name)) c.permission_overwrites = [...c.permission_overwrites, { id: ROLES.muet, type: 0, allow: "0", deny: String(VOIR) }];
    };
    const depart = salonsDuClan();
    punir(depart);
    const m = fauxDiscord(fausseBase().rpc, { salons: punir });
    await taper(m);
    for (const nom of ["média", "giveaway", "village-des-gaulois"]) expect(m.dernier()).toContain(`« ${nom} » ne se cache pas`);
    await taper(m, "faire");
    const apres = lire(m.salons(), sansAdministrateur());
    rienNeSOuvre(lire(depart, sansAdministrateur()), apres);
    for (const nom of ["média", "mon-gaulois"]) expect(voit(apres, m.salon(nom).id, [ROLES.membre, ROLES.muet]), nom).toBe(false);
    // Il change de place et de nom, sans changer de réglages ; le salon à archiver, lui, ne bouge pas.
    expect(m.salons().find((c) => c.id === m.salon("mon-gaulois").parent_id)?.name).toBe("🛖 → Le clan");
    expect(m.salons().find((c) => c.id === m.salon("giveaway").parent_id)?.name).toBe("🌐 → Informations");
    await taper(m, "remettre");
    expect(etatDes(m.salons())).toEqual(etatDes(depart));
  });

  it("un nom refusé n'empêche pas le salon de bouger ; relancer finit, et tout se remet", async () => {
    let limite = true;
    const { rpc } = fausseBase();
    const m = fauxDiscord(rpc, { refuser: (_, __, body) => (limite && typeof body["name"] === "string" && body["type"] === undefined ? 429 : undefined) });
    await taper(m, "faire");
    expect(m.dernier()).toContain("Pas encore tout rangé");
    expect(m.dernier()).toContain("relancez dans dix minutes");
    expect(m.salons().find((c) => c.id === m.salon("village-des-gaulois").parent_id)?.name).toBe("🛖 → Le clan");
    limite = false;
    await taper(m, "faire");
    expect(m.salon("mon-gaulois")).toBeDefined();
    expect(m.salons().filter((c) => c.name === "🛖 → Le clan")).toHaveLength(1);
    await taper(m, "remettre");
    expect(etatDes(m.salons())).toEqual(etatDes(salonsDuClan()));
  });

  it("une catégorie que Discord refuse de créer laisse ses salons où ils sont", async () => {
    const m = fauxDiscord(fausseBase().rpc, { refuser: (methode, _, body) => (methode === "POST" && String(body["name"]).includes("clan") ? 403 : undefined) });
    await taper(m, "faire");
    expect(m.salons().find((c) => c.id === m.salon("village-des-gaulois").parent_id)?.name).toBe("🌐 → Informations");
    expect(m.dernier()).toContain("Discord a refusé : Le clan");
    // Ceux qui restent gardent leur rang : l'ordre d'Informations ne se mélange pas.
    const rang = (nom: string): number => m.salon(nom).position;
    expect(rang("village-des-gaulois")).toBe(salonsDuClan().find((c) => c.name.endsWith("village-des-gaulois"))!.position);
  });

  it("retire aussitôt une catégorie que le serveur n'a pas pu noter : rien ne reste qu'on ne saurait remettre", async () => {
    const m = fauxDiscord(fausseBase(true, true, false).rpc);
    await taper(m, "faire");
    expect(m.salons().filter((c) => c.type === 4).map((c) => c.name)).toEqual(salonsDuClan().filter((c) => c.type === 4).map((c) => c.name));
    expect(m.salons().find((c) => c.id === m.salon("village-des-gaulois").parent_id)?.name).toBe("🌐 → Informations");
    expect(m.dernier()).toContain("Pas encore tout rangé");
  });

  it.each([
    ["Discord refuse de retirer une catégorie", (methode: string) => methode === "DELETE"],
    // La première lecture sert à remettre ; celle d'après, à voir si la catégorie est vide.
    ["le serveur ne se relit pas à la fin", (methode: string, chemin: string, deja: boolean) => methode === "GET" && chemin.endsWith("/channels") && deja],
  ])("« Tout remettre » garde tout, et se relance, si %s", async (_, casse) => {
    const { base, rpc } = fausseBase();
    let panne = false;
    let deja = false;
    const m = fauxDiscord(rpc, {
      refuser: (methode, chemin) => {
        if (panne && methode === "PATCH") deja = true;
        return panne && casse(methode, chemin, deja) ? 500 : undefined;
      },
    });
    await taper(m, "faire");
    panne = true;
    await taper(m, "remettre");
    expect(m.dernier()).toContain("Pas encore tout remis");
    expect(base.avant).not.toBeNull();
    expect(base.fins.at(-1)).toEqual([false, 18]);
    panne = false;
    await taper(m, "remettre");
    expect(m.dernier()).toContain("Tout est remis comme avant");
    expect(etatDes(m.salons())).toEqual(etatDes(salonsDuClan()));
    expect(base.avant).toBeNull();
  });

  it("garde une catégorie créée où l'équipe a mis un autre salon", async () => {
    const m = fauxDiscord(fausseBase().rpc);
    await taper(m, "faire");
    const clan = m.salons().find((c) => c.name === "🛖 → Le clan")!;
    m.salons().push({ id: id(990), type: 0, name: "nouveau-salon", position: 9, parent_id: clan.id, permission_overwrites: [], topic: null } satisfies FauxSalon);
    await taper(m, "remettre");
    expect(m.salons().some((c) => c.id === clan.id)).toBe(true);
    expect(m.salons().some((c) => c.name === "📦 → Archives")).toBe(false);
    expect(m.dernier()).toContain("« Le clan » reste");
  });

  it("ne change rien si comment c'était n'a pas pu être gardé", async () => {
    const m = fauxDiscord(fausseBase(true, false).rpc);
    await taper(m, "faire");
    expect(m.ecrits).toEqual([]);
    expect(m.dernier()).toContain("Rien n'a changé");
  });

  it("demande « Administrateur » avant de ranger comme de remettre", async () => {
    for (const bouton of [undefined, "faire", "remettre"]) {
      const m = fauxDiscord(fausseBase().rpc, { robotAdministre: false });
      await taper(m, bouton);
      expect(m.ecrits).toEqual([]);
      expect(m.dernier()).toContain("Le robot ne voit pas tous les salons");
    }
  });

  it("refuse qui n'est pas admin du site, sans rien lire", async () => {
    for (const bouton of [undefined, "voir", "detail", "faire", "remettre"]) {
      const m = fauxDiscord(fausseBase(false).rpc);
      await taper(m, bouton);
      expect([m.lus, m.ecrits]).toEqual([[], []]);
      expect(m.dernier()).toContain(RANGER_MESSAGES.forbidden);
    }
  });

  it("refuse un bouton inconnu et un autre serveur", async () => {
    const m = fauxDiscord(fausseBase().rpc);
    expect(await rangerInteraction(interaction(), "ranger:autre", m.deps).json()).toMatchObject({ data: { content: RANGER_MESSAGES.stale } });
    expect(await rangerCommand(interaction({ guild_id: id(5) }), m.deps).json()).toMatchObject({ data: { content: RANGER_MESSAGES.wrongPlace } });
    expect(RANGER_COMMAND.default_member_permissions).toBe("32");
  });

  it("écrit des messages que Discord accepte, et qui ne préviennent personne", async () => {
    const m = fauxDiscord(fausseBase().rpc);
    for (const bouton of [undefined, "detail", "faire", "remettre"]) await taper(m, bouton);
    for (const message of m.messages as { allowed_mentions: unknown; components: { type: number; content?: string; components?: { label: string }[] }[] }[]) {
      expect(message.allowed_mentions).toEqual({ parse: [] });
      for (const c of message.components) {
        if (c.type === 10) expect(c.content!.length).toBeLessThan(4000);
        else expect(c.components!.length).toBeLessThanOrEqual(5);
      }
    }
    expect(detailDuPlan(faireLePlan(lire(salonsDuClan())))).not.toMatch(/→|>\s*$/);
  });
});
