import { describe, expect, it } from "vitest";
import { lireServeur, type Serveur } from "../../supabase/functions/code-discord/bilan";
import { RANGER_COMMAND } from "../../supabase/functions/code-discord/definitions";
import { detailDuPlan, lireAvant, RANGER_MESSAGES, rangerCommand, rangerInteraction, resumeDuPlan } from "../../supabase/functions/code-discord/ranger";
import { DROITS_DU_ROBOT, faireLePlan, photo, PLAN, ROLE_DU_ROBOT } from "../../supabase/functions/code-discord/rangement";
import { channelPermissions } from "../../supabase/functions/code-discord/tickets";
import { etatDes, fauxDiscord, guilde, GUILDE, id, interaction, JOUEUR, ROBOT, ROBOTS, ROLES, salonsDuClan, VOIR, type FauxSalon } from "./ranger-banc";

const lire = (salons: unknown[], g: unknown = guilde()): Serveur => lireServeur(g, salons)!;
const voit = (s: Serveur, salon: string, roles: readonly string[]): boolean => (channelPermissions(s.id, s.roles, roles, "", s.salons.find((c) => c.id === salon)!.overwrites) & VOIR) !== 0n;

const planDe = (s: Serveur) => faireLePlan(s, { id: ROBOT, roles: [ROLES.gaulois] });

/** La base, en mémoire : les vraies fonctions SQL sont essayées dans ranger-serveur.test.ts. */
function fausseBase(admin = true, commencer = true, noter = true) {
  const base = { avant: null as null | { salons: Record<string, unknown>; positions: Record<string, unknown> }, crees: {} as Record<string, unknown>, fins: [] as unknown[], lieux: null as null | Record<string, string>, demandes: { ok: true, partage: false, webhook: null, canal: null } as Record<string, unknown> };
  const rpc = async (nom: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    if (nom === "ranger_etat") return { ok: true, admin, a_remettre: base.avant !== null, en_cours: false, avant: admin ? structuredClone(base.avant) : null };
    if (nom === "ranger_commencer") {
      if (!commencer) return null;
      const neuf = structuredClone(args["p_avant"]) as NonNullable<typeof base.avant>;
      base.avant = { salons: { ...neuf.salons, ...base.avant?.salons }, positions: { ...neuf.positions, ...base.avant?.positions } };
    } else if (nom === "ranger_noter") {
      if (!noter) return null;
      const dOrigine = Object.entries(base.crees).filter(([cle]) => /^(webhook|droits):/.test(cle));
      Object.assign(base.crees, args["p_crees"], Object.fromEntries(dOrigine));
    }
    else if (nom === "salons_lieux_noter") base.lieux = args["p_lieux"] as Record<string, string>;
    else if (nom === "salons_lieux") return { ok: true, lieux: base.lieux ?? {} };
    else if (nom === "ranger_demandes") return base.demandes;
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
  const plan = planDe(lire(salonsDuClan()));
  const nomDe = (numero: string): string => salonsDuClan().find((c) => c.id === numero)!.name;
  const dans = (lieu: string): string[] => plan.changements.filter((c) => c.lieu === lieu && c.vers).map((c) => nomDe(c.id));

  it("met chaque salon où la maquette le dit", () => {
    expect(dans("clan")).toEqual(["🏅〃tracker-victoire", "🏆〃classements-points", "・「📋」gal-rapport", "・「🛖」village-des-gaulois", "・「🎟️」boosters", "・「💲」marché-des-gaulois"]);
    expect(dans("archives")).toEqual(["・「🎉」giveaway", "👾〃duel-gaulois", "info-pixel-map", "historique", "cmd-bot", "🔊│Vocal Duo", "🔊│Vocal Trio", "🔊│Vocal Quatuor", "➕ Créer ton vocal", "Membres [GAL] : 731"]);
    expect([dans("textuel"), dans("tournois")]).toEqual([[], []]);
    expect(plan.neufs.map((n) => n.nom)).toEqual(["➕│créer-ton-vocal", "🛎️・panel"]);
    expect([plan.manques, plan.doubles]).toEqual([[], []]);
    expect(plan.creer.map((c) => c.nom)).toEqual(["🛖 → Le clan", "📦 → Archives"]);
  });

  it("ne touche ni aux tickets, ni aux logs, ni à ce qui reste où il est", () => {
    const touches = new Set(plan.changements.map((c) => nomDe(c.id)));
    for (const nom of ["🟠・aide-pseudo-secret", "ticket-pseudo-secret", "logs-tickets", "logs-all", "rôles", "🔊│Vocal 1", "chat-staff", "commandes-staff", "modérateur", "dév", "💬〃général"]) expect(touches, nom).not.toContain(nom);
  });

  it("dit où le robot travaille, et les deux catégories qu'il tient", () => {
    const noms = Object.fromEntries(Object.entries(plan.lieux).map(([lieu, n]) => [lieu, n.startsWith("neuf:") ? n : nomDe(n)]));
    expect(noms).toEqual({
      roles: "・「👥」rôles", tickets: "・「🎫」ticket", nouveaux: "・「👋」nouveaux", rapport: "・「📋」gal-rapport", classement: "🏆〃classements-points", boosters: "・「🎟️」boosters",
      general: "💬〃général", creer: "neuf:creer", vocaux: "🔊 → Vocal", event: "🔊│Vocal EVENT", panel: "neuf:panel", panel_categorie: "🔒 → staff", opl: "annonce-opl",
    });
  });

  it("reconnaît le serveur tel que l'équipe l'a renommé depuis", () => {
    // Le relevé du 2 janvier 2027 : « Textuel » est devenu « Général », et quatre salons ont quitté « Informations ».
    const salons = salonsDuClan();
    salons.find((c) => c.name === "💬 → Textuel")!.name = "⚔️ → Général";
    salons.push({ id: id(980), type: 4, name: "🃏 → Village des Gaulois", position: 1, parent_id: null, permission_overwrites: [], topic: null });
    for (const c of salons) if (/gal-rapport|village-des-gaulois|marché-des-gaulois|boosters/.test(c.name)) c.parent_id = id(980);
    const p = planDe(lire(salons));
    expect([p.manques, p.doubles, p.creer.map((c) => c.lieu)]).toEqual([[], [], ["archives"]]);
    const noms = (numero: string) => p.changements.find((c) => c.id === numero)?.nom;
    expect([noms(id(980)), noms(salons.find((c) => c.name === "⚔️ → Général")!.id)]).toEqual(["🛖 → Le clan", "💬 → Textuel"]);
    expect(p.comptes.apres).toEqual(plan.comptes.apres);
    // Renommée sans rien garder de son nom, elle se reconnaît encore à ses salons.
    salons.find((c) => c.name === "⚔️ → Général")!.name = "La taverne";
    salons.find((c) => c.name === "🔒 → staff")!.name = "🔒 → Les chefs";
    expect(planDe(lire(salons)).manques).toEqual([]);
  });

  it("compte ce que voient un visiteur et un membre", () => {
    expect(plan.comptes).toEqual({ avant: { nouveau: 28, membre: 30 }, apres: { nouveau: 11, membre: 23 } });
  });

  it("nomme les rôles qui comptent comme membres et comme équipe, avant tout changement", () => {
    const resume = resumeDuPlan(plan);
    const ligne = (qui: string): string => resume.split("\n").find((l) => l.startsWith(`Comptent comme ${qui} : `))!;
    expect(plan.roles.membres).toContain(ROLES.membre);
    expect(plan.roles.equipe).toEqual(expect.arrayContaining([ROLES.staff, ROLES.moderateur]));
    for (const r of plan.roles.membres) expect(ligne("membres")).toContain(`<@&${r}>`);
    for (const r of plan.roles.equipe) expect(ligne("équipe")).toContain(`<@&${r}>`);
    // Un robot, un simple rôle d'âge ou « Muet » ne sont ni des membres ni l'équipe.
    for (const r of [...ROBOTS, ROLES.age, ROLES.muet, ROLES.boosteur]) expect(resume).not.toContain(`<@&${r}>`);
    const avec = (n: number): string => resumeDuPlan({ ...plan, changements: [], roles: { membres: [], equipe: Array.from({ length: n }, (_, i) => id(500 + i)) } });
    expect(avec(13)).toContain(`<@&${id(509)}> et 3 autres.`);
    expect(avec(13)).not.toContain(id(510));
    expect(avec(11)).toContain(`<@&${id(509)}> et 1 autre.`);
    expect(avec(13)).not.toContain("Comptent comme membres");
  });

  it("dit salon par salon les rôles qui verront vraiment, même ceux d'un salon déjà privé", () => {
    const acces = (nom: RegExp) => plan.acces.find((a) => a.salons.some((n) => !n.startsWith("neuf:") && nom.test(nomDe(n))))?.roles;
    expect(acces(/média$/)).toEqual(expect.arrayContaining([ROLES.membre]));
    expect(acces(/giveaway$/)).toEqual([ROLES.staff, ROLES.moderateur]);
    // Déjà privés, ils gardent leurs rôles à eux : le plan ne promet pas l'équipe.
    expect([acces(/^dév$/), acces(/^historique$/)]).toEqual([[ROLES.dev], []]);
    expect(acces(/règlement$/)).toBeUndefined();
    const detail = detailDuPlan(plan);
    expect(detail).toContain(`<#${salonsDuClan().find((c) => c.name === "dév")!.id}> : <@&${ROLES.dev}>`);
    expect(detail).toMatch(/> : aucun rôle\n/);
  });

  it("dit aussi qui verra un salon qui n'existe pas encore", () => {
    expect(plan.acces.find((a) => a.salons.includes("neuf:panel"))?.roles).toEqual([ROLES.staff, ROLES.moderateur]);
    // créer-ton-vocal naît ouvert à tous : il n'est pas dans la liste.
    expect(plan.acces.some((a) => a.salons.includes("neuf:creer"))).toBe(false);
    const ligne = detailDuPlan(plan).split("\n").find((l) => /(^| )panel( |$)/.test(l))!;
    expect(ligne).toContain(`<@&${ROLES.staff}> <@&${ROLES.moderateur}>`);
  });

  it("coupe un détail trop long entre deux lignes, et le dit", () => {
    const long = detailDuPlan({ ...plan, acces: Array.from({ length: 200 }, (_, i) => ({ salons: [id(600 + i)], roles: [ROLES.membre] })) });
    expect(long.length).toBeLessThan(3800);
    expect(long).toMatch(/> : <@&[0-9]+>\n⚠️ La suite ne tient pas dans ce message\.$/);
  });

  it("laisse deux salons du même nom où ils sont, et le dit", () => {
    const salons = salonsDuClan().map((c) => (c.name === "chat-staff" ? { ...c, name: "média" } : c));
    salons.find((c) => c.name.endsWith("〃média"))!.parent_id = null;
    const double = planDe(lire(salons));
    expect(double.doubles).toHaveLength(1);
    expect(double.changements.some((c) => /média$/.test(c.avant.nom))).toBe(false);
    expect(resumeDuPlan(double)).toContain("aucun des deux ne bouge");
  });

  it("ne range rien dans une catégorie qui n'existe pas, et le dit", () => {
    const sans = planDe(lire(salonsDuClan().map((c) => (c.name === "🔊 → Vocal" ? { ...c, name: "💬 → Textuel" } : c))));
    expect(sans.manques).toEqual(["La catégorie « Textuel », absente ou en double : ses salons ne bougent pas", "La catégorie « Vocal », absente ou en double : ses salons ne bougent pas"]);
    expect(sans.changements.some((c) => c.lieu === "textuel" || c.lieu === "vocal")).toBe(false);
    expect([sans.neufs.map((n) => n.lieu), sans.lieux.vocaux, sans.lieux.creer]).toEqual([["panel"], undefined, undefined]);
  });

  it("sans le rôle des membres ni salon modèle, ne cache aucun salon", () => {
    const g = guilde();
    const sans = planDe(lire(salonsDuClan().filter((c) => !c.name.endsWith("général-gal")), { ...g, roles: g.roles.filter((r) => r.id !== ROLES.membre) }));
    expect(sans.changements.some((c) => c.cache === "membres")).toBe(false);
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
    // Un texte et un vocal peuvent porter le même nom : « Créer ton vocal » est les deux.
    const cles = PLAN.flatMap((p) => p.cles.map((c) => `${p.vocal ? "vocal " : ""}${c}`));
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
    expect(m.dernier()).toContain("10 salons partent aux archives");
    expect(m.dernier()).toContain("Un visiteur verra 11 salons au lieu de 28, un membre 23 au lieu de 30.");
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
    expect(m.salons().filter((c) => c.type === 4).sort((a, b) => a.position - b.position).map((c) => c.name)).toEqual(["🌐 → Informations", "🛖 → Le clan", "💬 → Textuel", "🔊 → Vocal", "🗂️ → Tournois", "🔒 → Panel Staff", "🎫→Tickets", "📂 → logs", "📦 → Archives"]);
    expect(m.ecrits.some((e) => e.methode === "DELETE")).toBe(false);
    expect(m.dernier()).toContain("Le serveur est rangé");
    expect(m.dernier()).toContain("Les panneaux arrivent dans leurs salons");
    // Les salons du robot sont notés avec leur vrai numéro, celui qui vient de naître compris.
    expect(base.lieux).toMatchObject({ creer: m.salon("créer-ton-vocal").id, panel: m.salon("panel").id, general: m.salon("général").id });
    expect(Object.values(base.lieux!).every((n) => /^[0-9]{17,20}$/.test(n))).toBe(true);
    expect(parent("créer-ton-vocal")).toBe("🔊 → Vocal");

    await taper(m);
    expect(m.dernier()).toContain("Le serveur est rangé");

    await taper(m, "remettre");
    expect(m.dernier()).toContain("Tout est remis comme avant");
    expect(etatDes(m.salons())).toEqual(etatDes(salonsDuClan()));
    expect([base.lieux, m.roles().some((r) => r.name === ROLE_DU_ROBOT)]).toEqual([{}, false]);
    expect(base.fins.map((f) => (f as unknown[])[0])).toEqual([false, true]);
  });

  /** Le serveur tel que le rangement du 2 janvier 2027 l'a laissé, et ce qu'il avait gardé pour « Tout remettre ». */
  const dejaRange = (base: ReturnType<typeof fausseBase>["base"]) => (salons: FauxSalon[]): void => {
    const un = (nom: RegExp): FauxSalon => salons.find((c) => c.type !== 4 && nom.test(c.name))!;
    const touches = [un(/commandes-staff$/), un(/boosters$/), un(/^modérateur$/), un(/^dév$/)];
    base.avant = {
      salons: Object.fromEntries(touches.map((c) => [c.id, { nom: c.name, parent: c.parent_id, position: c.position, reglages: structuredClone(c.permission_overwrites) }])),
      positions: Object.fromEntries(salons.map((c) => [c.id, c.position])),
    };
    salons.push({ id: id(990), type: 4, name: "📦 → Archives", position: 9, parent_id: null, permission_overwrites: [], topic: null });
    touches[0]!.name = "🛎️・panel";
    for (const c of touches.slice(1)) c.parent_id = id(990);
    // Ce que les archives lui ont donné : l'équipe seule, les robots qui le voyaient et les accès en propre. Le rôle « (outils) » est né après.
    const seul = (r: string, droits: bigint) => ({ id: r, type: 0, allow: String(droits), deny: "0" });
    touches[1]!.permission_overwrites = [...touches[1]!.permission_overwrites, { id: GUILDE, type: 0, allow: "0", deny: String(VOIR) }, seul(ROLES.staff, VOIR | (1n << 16n)), seul(ROLES.moderateur, VOIR | (1n << 16n)), seul(ROLES.gaulois, VOIR)];
    base.crees = { archives: id(990), [`webhook:${id(972)}`]: salons.find((c) => c.name === "info-site-gal")!.id };
    base.demandes = { ok: true, partage: false, webhook: id(972), canal: touches[0]!.id };
  };

  it("change d'avis : rend leur place et leurs accès aux salons archivés, son nom à commandes-staff, et donne un salon au panel", async () => {
    const { base, rpc } = fausseBase();
    const m = fauxDiscord(rpc, { webhooks: { [id(972)]: "🛎️・panel" }, salons: dejaRange(base) });
    const avant = lire(salonsDuClan());
    const celui = (nom: string): string => avant.salons.find((c) => c.name.endsWith(nom))!.id;
    await taper(m);
    for (const phrase of ["3 salons sortent des archives** : boosters, dév, modérateur.", "panel redevient commandes-staff", "naissent** : créer-ton-vocal, panel."]) expect(m.dernier()).toContain(phrase);

    await taper(m, "faire");
    expect(m.dernier()).toContain("Le serveur est rangé");
    const de = (n: string) => m.salons().find((c) => c.id === n)!;
    const dans = (n: string): string => de(de(n).parent_id!).name;
    expect(de(celui("commandes-staff")).name).toBe("commandes-staff");
    expect([m.salon("・panel").id === celui("commandes-staff"), base.lieux!["panel"] === m.salon("・panel").id, dans(m.salon("・panel").id)]).toEqual([false, true, "🔒 → Panel Staff"]);
    expect([dans(celui("commandes-staff")), dans(celui("modérateur")), dans(celui("dév")), dans(celui("boosters"))]).toEqual(["🔒 → Panel Staff", "🔒 → Panel Staff", "🔒 → Panel Staff", "🛖 → Le clan"]);
    expect([base.lieux!["boosters"], m.ou(id(972))]).toEqual([celui("boosters"), "🛎️・panel"]);
    const apres = lire(m.salons());
    // Les membres revoient boosters, pas les visiteurs ; modérateur et dév n'ont pas changé de lecteurs.
    expect([voit(apres, celui("boosters"), [ROLES.membre]), voit(apres, celui("boosters"), [])]).toEqual([true, false]);
    for (const nom of ["modérateur", "dév"]) for (const r of Object.values(ROLES)) expect(voit(apres, celui(nom), [r]), nom).toBe(voit(avant, celui(nom), [r]));

    await taper(m);
    expect(m.dernier()).toContain("Le serveur est rangé");
    await taper(m, "remettre");
    expect(m.dernier()).toContain("Tout est remis comme avant");
    expect([etatDes(m.salons()), m.ou(id(972))]).toEqual([etatDes(salonsDuClan()), "info-site-gal"]);
  });

  it("rend ses accès à un salon sorti des archives à la main, mais ne rouvre pas celui que le staff a fermé lui-même", async () => {
    for (const [change, rouvert] of [[false, true], [true, false]] as const) {
      const { base, rpc } = fausseBase();
      const m = fauxDiscord(rpc, {
        webhooks: { [id(972)]: "🛎️・panel" },
        salons: (l) => {
          dejaRange(base)(l);
          const boosters = l.find((c) => c.name.endsWith("boosters"))!;
          if (change) boosters.permission_overwrites = boosters.permission_overwrites.filter((o) => o.id !== ROLES.moderateur);
          else boosters.parent_id = l.find((c) => c.name === "🌐 → Informations")!.id;
        },
      });
      const boosters = m.salon("boosters").id;
      await taper(m, "faire");
      expect([voit(lire(m.salons()), boosters, [ROLES.membre]), voit(lire(m.salons()), boosters, [])]).toEqual([rouvert, false]);
    }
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
    for (const nom of ["gal-rapport", "tracker-victoire", "classement", "mon-gaulois", "boosters", "marché", "nouveaux", "média", "route-de-l-infini", "commandes", "afk +15m"]) {
      expect(voit(apres, m.salon(nom).id, [ROLES.membre]), nom).toBe(true);
      // Ni un visiteur, ni quelqu'un qui booste le serveur sans être du clan.
      for (const roles of [[], [ROLES.boosteur]]) expect(voit(apres, m.salon(nom).id, roles), nom).toBe(false);
    }
    for (const nom of ["giveaway", "duel-gaulois", "Membres [GAL] : 731"]) {
      expect(voit(apres, m.salon(nom).id, [ROLES.membre]), nom).toBe(false);
      expect(voit(apres, m.salon(nom).id, [ROLES.membre, ROLES.staff]), nom).toBe(true);
    }
    expect(voit(apres, m.salon("dév").id, [ROLES.membre, ROLES.staff])).toBe(false);
    // Ce que le plan annonçait est ce que Discord a reçu, rôle par rôle.
    const annonce = planDe(avant);
    expect(annonce.acces.flatMap((x) => x.salons).length).toBeGreaterThan(15);
    const annonces = new Map(annonce.acces.flatMap((x) => x.salons.map((n) => [n, x.roles] as const)));
    const gens = avant.roles.filter((r) => r.id !== GUILDE && (r.permissions & 8n) === 0n && !(ROBOTS as readonly string[]).includes(r.id)).map((r) => r.id);
    for (const [n, roles] of annonces) expect(gens.filter((r) => voit(apres, n === "neuf:panel" ? m.salon("・panel").id : n, [r])), n).toEqual(roles);
    // Et la liste est complète : tout salon du plan qui n'y est pas est ouvert aux visiteurs.
    for (const n of Object.values(annonce.ordre).flat()) if (!n.startsWith("neuf:") && !annonces.has(n)) expect(voit(apres, n, []), m.salons().find((c) => c.id === n)?.name).toBe(true);
    // Un accès donné en propre à quelqu'un, robot ou joueur, survit à l'archivage.
    expect(m.salon("boosters").permission_overwrites).toContainEqual({ id: JOUEUR, type: 1, allow: String(VOIR), deny: "0" });
  });

  it("laisse au robot, sans « Administrateur », tout ce qu'il lui faut là où il travaille", async () => {
    const { base, rpc } = fausseBase();
    const m = fauxDiscord(rpc);
    await taper(m, "faire");
    const role = m.roles().find((r) => r.name === ROLE_DU_ROBOT)!;
    expect([BigInt(role.permissions), m.siens()]).toEqual([DROITS_DU_ROBOT, [ROLES.gaulois, role.id]]);
    expect(DROITS_DU_ROBOT & 8n).toBe(0n);
    const s = lire(m.salons(), { ...guilde(false), roles: m.roles().map((r) => (r.id === ROLES.gaulois ? { ...r, permissions: "0" } : r)) });
    const ecrire = VOIR | (1n << 11n) | (1n << 14n) | (1n << 15n) | (1n << 16n);
    for (const [lieu, numero] of Object.entries(base.lieux!)) {
      const il = channelPermissions(s.id, s.roles, m.siens(), ROBOT, s.salons.find((c) => c.id === numero)!.overwrites);
      const voulu = lieu === "nouveaux" ? VOIR | (1n << 16n) : lieu === "event" || lieu === "panel_categorie" ? VOIR | (1n << 4n) : ecrire;
      expect(il & voulu, lieu).toBe(voulu);
    }
    // Un visiteur clique dans créer-ton-vocal, il n'y écrit pas.
    expect(channelPermissions(s.id, s.roles, [], "", s.salons.find((c) => c.id === base.lieux!["creer"])!.overwrites) & (VOIR | (1n << 11n))).toBe(VOIR);
  });

  it("fait suivre les demandes d'adhésion et les ramène ; les annonces d'opl restent chez elles", async () => {
    const { base, rpc } = fausseBase();
    const [opl, demandes] = [id(971), id(972)];
    const m = fauxDiscord(rpc, { webhooks: { [opl]: "annonce-opl", [demandes]: "info-site-gal" } });
    base.demandes = { ok: true, partage: false, webhook: demandes, canal: m.salon("info-site-gal").id };
    await taper(m, "faire");
    expect([m.ou(opl), m.ou(demandes)]).toEqual(["annonce-opl", "🛎️・panel"]);
    await taper(m, "remettre");
    expect([m.ou(opl), m.ou(demandes)]).toEqual(["annonce-opl", "info-site-gal"]);
    expect(etatDes(m.salons())).toEqual(etatDes(salonsDuClan()));
  });

  it("garde le panel et ses demandes si leur salon d'avant a été supprimé à la main", async () => {
    const { base, rpc } = fausseBase();
    const demandes = id(972);
    const m = fauxDiscord(rpc, { webhooks: { [demandes]: "info-site-gal" } });
    const avant = m.salon("info-site-gal").id;
    base.demandes = { ok: true, partage: false, webhook: demandes, canal: avant };
    await taper(m, "faire");
    m.salons().splice(m.salons().findIndex((c) => c.id === avant), 1);
    await taper(m, "remettre");
    expect(m.ou(demandes)).toBe("🛎️・panel");
    expect(m.dernier()).toContain("Tout est remis comme avant");
    expect(m.dernier()).toContain("« panel » reste : les demandes d'adhésion y arrivent");
    expect(m.salons().some((c) => c.name.endsWith("créer-ton-vocal"))).toBe(false);
  });

  it("ne change rien au serveur que le pilote a rangé de sa main (relevé du 2 janvier 2027, 15 h 17)", async () => {
    const { base, rpc } = fausseBase();
    const m = fauxDiscord(rpc);
    await taper(m, "faire");
    const salons = m.salons();
    // Ce qu'il a supprimé, renommé et déplacé.
    const partis = /info-pixel-map|^modérateur|historique|cmd-bot|commandes-staff|info-site-gal|tracker-défaites|Vocal (EVENT|Duo|Trio|Quatuor)|Créer ton vocal|^Membres \[GAL\]/;
    for (let i = salons.length - 1; i >= 0; i--) if (salons[i]!.type !== 4 && partis.test(salons[i]!.name)) salons.splice(i, 1);
    const noms: Record<string, string> = { "annonce-opl": "🔔・annonce-opl", "général-opl": "💬・général-opl", "annonce-staff": "🔔・annonce-staff", "chat-staff": "🛡️・chat-staff", admin: "🛡️・admin", dév: "🛡️・dév" };
    for (const c of salons) c.name = noms[c.name] ?? c.name;
    const ordre = {
      "🌐 → Informations": ["règlement", "」annonce", "rôles", "ticket", "grades", "nouveaux"],
      "🛖 → Le clan": ["tracker-victoire", "classement", "gal-rapport", "mon-gaulois", "boosters", "marché"],
      "💬 → Textuel": ["anti-bot", "général", "général-gal", "média", "route-de-l-infini", "commandes"],
      "🔊 → Vocal": ["créer-ton-vocal", "Vocal 1", "Vocal 2", "Vocal 3", "afk +15m"],
      "🗂️ → Tournois": ["annonce-opl", "général-opl"],
      "🔒 → Panel Staff": ["panel", "annonce-staff", "chat-staff", "admin", "dév"],
      "📦 → Archives": ["giveaway", "duel-gaulois"],
    };
    for (const [categorie, dedans] of Object.entries(ordre)) {
      const la = salons.find((c) => c.type === 4 && c.name === categorie)!;
      const eux = dedans.map((nom) => salons.find((c) => c.type !== 4 && c.name.endsWith(nom) && !/^logs|^rôles$/.test(c.name))!);
      eux.forEach((c, position) => Object.assign(c, { parent_id: la.id, position }));
      expect(salons.filter((c) => c.parent_id === la.id).length, categorie).toBe(dedans.length);
    }
    const plan = faireLePlan(lire(salons, guilde()), { id: ROBOT, roles: [ROLES.gaulois] }, lireAvant(base.avant)!.salons);
    expect([plan.changements, plan.neufs, plan.creer, plan.manques, plan.doubles, plan.ordreAFaire]).toEqual([[], [], [], [], [], false]);
    expect(plan.lieux.opl).toBe(m.salon("annonce-opl").id);
    // Seul Vocal EVENT, supprimé, reste à sortir de la liste du robot.
    const avant = etatDes(salons);
    await taper(m);
    expect(m.dernier()).toContain("Cliquez « Ranger » pour finir");
    await taper(m, "faire");
    expect([etatDes(m.salons()), "event" in base.lieux!]).toEqual([avant, false]);
    await taper(m);
    expect(m.dernier()).not.toContain("pour finir");
    // « Tout remettre » laisse de côté ce qu'il a supprimé.
    await taper(m, "remettre");
    expect(m.dernier()).toContain("Tout est remis comme avant");
  });

  it("dit ce qui reste à faire quand un message ne peut pas suivre", async () => {
    const { base, rpc } = fausseBase();
    base.demandes = { ok: true, partage: true, webhook: null, canal: id(1) };
    const m = fauxDiscord(rpc);
    await taper(m, "faire");
    expect(m.dernier()).toContain("Direction du site");
  });

  it("garde créer-ton-vocal si quelqu'un y a écrit", async () => {
    const m = fauxDiscord(fausseBase().rpc, { lettres: { "➕│créer-ton-vocal": [{ author: { id: ROBOT } }, { author: { id: JOUEUR } }] } });
    await taper(m, "faire");
    await taper(m, "remettre");
    expect(m.salon("créer-ton-vocal")).toBeDefined();
    expect(m.dernier()).toContain("« créer-ton-vocal » reste : il y a des messages dedans");
  });

  it("garde le panel s'il a reçu une demande d'adhésion, ou trop de messages pour tous les lire", async () => {
    for (const lettres of [[{ author: { id: id(972) }, webhook_id: id(972) }], Array.from({ length: 100 }, () => ({ author: { id: ROBOT } }))]) {
      const m = fauxDiscord(fausseBase().rpc, { lettres: { "🛎️・panel": lettres } });
      await taper(m, "faire");
      await taper(m, "remettre");
      expect(m.salon("panel")).toBeDefined();
      expect(m.dernier()).toContain("« panel » reste : il y a des messages dedans");
    }
  });

  it("un rangement arrêté avant d'avoir noté où travaille le robot se finit en relançant", async () => {
    const { base, rpc } = fausseBase();
    const m = fauxDiscord(rpc);
    await taper(m, "faire");
    const notes = base.lieux;
    base.lieux = null;
    await taper(m);
    expect(m.dernier()).toContain("Cliquez « Ranger » pour finir");
    await taper(m, "faire");
    expect(m.dernier()).toContain("Le serveur est rangé");
    expect(base.lieux).toEqual(notes);
  });

  it("sans savoir qui est l'équipe, ne cache et n'archive rien derrière elle", () => {
    const g = guilde();
    const sansEquipe = { ...lire(salonsDuClan().filter((c) => !/staff/.test(c.name))), roles: lire(salonsDuClan()).roles.filter((r) => r.name !== "Staff") };
    const p = planDe(sansEquipe);
    expect(g.roles.some((r) => r.name === "Staff")).toBe(true);
    expect(p.manques.join()).toContain("Les rôles de l'équipe");
    expect(p.changements.filter((c) => c.lieu === "archives" || c.cache === "equipe")).toEqual([]);
    expect(p.neufs.map((n) => n.lieu)).not.toContain("panel");
  });

  it("créer-ton-vocal reprend les réglages de sa catégorie, sans laisser personne y écrire", () => {
    const salons = salonsDuClan().map((c) => (c.type === 4 && /vocal/i.test(c.name) ? { ...c, permission_overwrites: [{ id: ROLES.muet, type: 0, allow: "0", deny: String(VOIR) }, { id: ROLES.membre, type: 0, allow: String(VOIR | (1n << 11n)), deny: "0" }] } : c));
    const neuf = planDe(lire(salons)).neufs.find((n) => n.lieu === "creer")!;
    expect(neuf.reglages.find((o) => o.id === ROLES.muet)).toMatchObject({ deny: VOIR });
    expect(neuf.reglages.find((o) => o.id === ROLES.membre)).toMatchObject({ allow: VOIR });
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
    const nombre = (l: readonly FauxSalon[]): number => l.filter((c) => c.type === 4).length;
    expect([nombre(m.salons()), m.salons().length]).toEqual([nombre(salonsDuClan()), salonsDuClan().length]);
    expect([m.roles().some((r) => r.name === ROLE_DU_ROBOT), m.siens()]).toEqual([false, [ROLES.gaulois]]);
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
    expect((base.fins.at(-1) as unknown[])[0]).toBe(false);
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
    expect(detailDuPlan(planDe(lire(salonsDuClan())))).not.toMatch(/→|>\s*$/);
  });
});
