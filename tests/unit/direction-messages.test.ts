import { describe, expect, it } from "vitest";
import { lireSalons, salonsFermes } from "../../src/lib/compte/direction-salons";
import { annonceDe, cherchable, empeche, enAttente, etatSurDiscord, lireMessages, pageBlanche, prevenir, quiEstPrevenu, reprendre, sortDe, uneCarte, type Brouillon } from "../../src/lib/compte/direction-messages";

const NOW = "2026-12-29T20:00:00Z";
const ilYA = (minutes: number) => new Date(Date.parse(NOW) - minutes * 60_000).toISOString();
const BASE = "https://exemple.supabase.test";
const surDiscord = (plus: Record<string, unknown> = {}) => ({ salon: "canal:111", nom: "💬〃général", message: { content: "Bonsoir" }, envoye: true, pose: true, status: 200, ...plus });
const lire = (discord: unknown, annonce: unknown = null, le = ilYA(1)) => lireMessages({ now: NOW, messages: [{ cle: "d1", le, par: "Boudica", discord, annonce }] })!.messages[0]!;
const etat = (plus: Record<string, unknown>, le?: string) => etatSurDiscord(lire(surDiscord(plus), null, le), Date.parse(NOW));

describe("les messages envoyés, relus du serveur", () => {
  it("écarte ce qui est illisible sans rien inventer", () => {
    expect(lireMessages(null)).toBeNull();
    expect(lireMessages({ now: "hier", messages: [] })).toBeNull();
    expect(lireMessages({ now: NOW, messages: [{ cle: "x1", le: NOW, discord: {} }, { cle: "a2", le: NOW }, 3] })?.messages).toEqual([]);
  });

  it("dit où en est chaque message, avec la raison quand il n'y est pas", () => {
    expect(etat({})).toEqual({ ton: "ok", mot: "Sur Discord" });
    expect(etat({ attend: true })?.mot).toBe("Le robot ouvre le salon");
    expect(etat({ attend: true }, ilYA(11))).toMatchObject({ ton: "bad", mot: "Pas parti" });
    expect(etat({ retireStatus: 1, retire_status: 204 })).toEqual({ ton: "", mot: "Retiré" });
    expect(etat({ retire_le: ilYA(1) })?.mot).toBe("Retrait en cours");
    expect(etat({ retire_le: ilYA(5) })).toMatchObject({ ton: "warn", mot: "Pas retiré" });
    expect(etat({ corrige: false, corrige_le: ilYA(5), corrige_status: 200 })).toMatchObject({ mot: "Sur Discord" });
    expect(etat({ corrige: false, corrige_le: ilYA(5), corrige_status: 500 })).toMatchObject({ ton: "warn", mot: "Pas corrigé" });
    expect(etat({ pose: false, status: 404 })).toMatchObject({ ton: "bad", mot: "Refusé" });
    expect(etat({ pose: false, status: null, timed_out: true })).toMatchObject({ ton: "warn", mot: "Sans réponse" });
    expect(etat({ pose: false, status: null }, ilYA(5))).toEqual({ ton: "", mot: "Envoyé, sans nouvelle de Discord" });
  });

  it("range un message là où il se voit, et relit tant qu'une réponse manque", () => {
    const now = Date.parse(NOW);
    const annonce = { titre: "Soirée", texte: "Ce soir", visible: true };
    expect(sortDe(lire(surDiscord(), annonce), now)).toEqual(["discord", "site"]);
    expect(sortDe(lire(null, { ...annonce, visible: false }), now)).toEqual(["retire"]);
    expect(enAttente([lire(surDiscord({ attend: true }))], now)).toBe(true);
    expect(enAttente([lire(surDiscord())], now)).toBe(false);
    expect(cherchable(lire(surDiscord(), annonce))).toContain("Soirée");
  });

  it("reprend un message dans l'éditeur, sans salon si le robot ne le voit plus", () => {
    const m = lire(surDiscord());
    expect(reprendre(m, (c) => c, ["111"]).draft.salon).toBe("111");
    expect(reprendre(m, (c) => c, []).draft.salon).toBe("");
    const seul = reprendre(lire(null, { titre: "T", texte: "B", visible: true }), (c) => c, []);
    expect(seul).toMatchObject({ discord: false, site: true });
    expect(seul.draft.embeds[0]).toMatchObject({ title: "T", description: "B" });
  });
});

describe("le brouillon", () => {
  const avec = (plus: Partial<Brouillon>, carte?: Parameters<typeof uneCarte>[0]): Brouillon => {
    const b = pageBlanche("111");
    return { ...b, ...plus, draft: { ...b.draft, embeds: carte ? [uneCarte(carte)] : [] } };
  };

  it("n'envoie rien sans destination, sans salon connu ou sans texte", () => {
    expect(empeche(avec({ discord: false }), BASE, ["111"])).toEqual(["Choisissez où le publier."]);
    expect(empeche(avec({}, { title: "T" }), BASE, ["222"])).toContain("Choisissez un salon.");
    expect(empeche(avec({}), BASE, ["111"])).toHaveLength(1);
    expect(empeche(avec({}, { title: "T", description: "D" }), BASE, ["111"])).toEqual([]);
  });

  it("demande à l'accueil un titre et un texte", () => {
    const b = avec({ discord: false, site: true }, { title: "Soirée", description: "" });
    expect(empeche(b, BASE, [])).toEqual(["Il manque le texte."]);
    expect(annonceDe(avec({ site: true }, { title: "Soirée", description: "Ce soir" }), BASE)).toMatchObject({ titre: "Soirée", texte: "Ce soir" });
  });

  it("garde le même choix de qui est prévenu, à l'aller et au retour", () => {
    for (const p of ["tous", "doux", "rien"] as const) expect(quiEstPrevenu(prevenir(p))).toBe(p);
  });
});

describe("les salons où le robot ne peut pas écrire", () => {
  it("lit le droit de chaque salon ; un droit absent n'est pas un droit", () => {
    const lu = lireSalons({ ok: true, canaux: [{ id: "1", nom: "général", ouvre: true }, { id: "2", nom: "staff" }] })!;
    expect(lu.canaux.map((x) => x.ouvre)).toEqual([true, false]);
  });
  it("dit la raison, et si c'est partout", () => {
    expect(salonsFermes([{ ouvre: true }])).toBeNull();
    expect(salonsFermes([])).toBeNull();
    expect(salonsFermes([{ ouvre: true }, { ouvre: false }])).toMatch(/^Salons grisés.*Gérer les webhooks/);
    expect(salonsFermes([{ ouvre: false }])).toMatch(/^Le robot voit ces salons, mais/);
  });
});
