import { describe, expect, it } from "vitest";
import { adresseEnEcran } from "../../src/lib/rejeu/fiche-du-lecteur";
import { CODES, type FaitALEcran, type JoueurDuJournal, type JournalALEcran } from "../../src/lib/rejeu/journal-ecran";
import { pageDuLecteur } from "../../src/lib/rejeu/lecteur-jeu";
import { ETAPES_APRES_L_EXPLOIT, ETAPES_AVANT_L_EXPLOIT, orEnMots, RECUL_EN_AVANCE, tempsForts, TEMPS_FORTS_MAX, VITESSE_EN_AVANCE, type PartieDesTempsForts } from "../../src/lib/rejeu/temps-forts";

const joueur = (nom: string | null, camp: JoueurDuJournal["camp"], enPartie = false): JoueurDuJournal => ({ nom, camp, enPartie, numero: 0 });
const elimination = (etape: number, de: JoueurDuJournal, a: JoueurDuJournal, valeur: number): FaitALEcran => ({ etape, code: CODES.elimination, famille: "combats", de, a, cible: null, valeur, texte: "" });
const JEU = "https://gal-revoir.github.io/jeu/5004a6420d/#replay-viewer=";
const partie = (id: string, debut: string, autres: Partial<PartieDesTempsForts> = {}): PartieDesTempsForts => ({ partie: id, debut, carte: "Four Islands", victoire: true, jeu: JEU + id, faits: 10, ...autres });

describe("les temps forts du hall", () => {
  const dardar = joueur("Dardar", "gaulois");
  const solo = joueur("Solo", "adverse", true);
  it("garde, par victoire, l'élimination d'un joueur adverse par un Gaulois où le plus d'or a été pris", () => {
    const journaux: Record<string, JournalALEcran> = {
      a: {
        fin: 9000,
        faits: [
          elimination(100, dardar, solo, 500),
          elimination(200, dardar, joueur("Bot", "robot"), 9_000_000),
          elimination(300, dardar, joueur("France", "nation"), 9_000_000),
          elimination(400, joueur("Ennemi", "adverse", true), joueur("Tarvos", "gaulois"), 9_000_000),
          elimination(500, dardar, joueur(null, "adverse"), 9_000_000),
          elimination(600, joueur(null, "gaulois"), solo, 9_000_000),
          elimination(700, joueur("Belen", "gaulois", true), solo, 2_000),
        ],
      },
    };
    const t = tempsForts([partie("a", "2026-11-28T10:00:00Z")], (id) => journaux[id] ?? null);
    expect(t).toEqual([{ partie: "a", carte: "Four Islands", debut: "2026-11-28T10:00:00Z", etape: 700, de: "Belen", a: "Solo", or: 2_000, jeu: JEU + "a", membre: false }]);
  });
  it("laisse les défaites, les parties sans replay ou sans journal, et range les plus grosses prises d'abord", () => {
    const avec = (or: number): JournalALEcran => ({ fin: 9000, faits: [elimination(1000, dardar, solo, or)] });
    const journaux: Record<string, JournalALEcran> = { a: avec(10), b: avec(30), c: avec(20), d: avec(99), e: avec(99), f: avec(30) };
    const parties = [
      partie("a", "2026-11-28T10:00:00Z"),
      partie("b", "2026-11-27T10:00:00Z"),
      partie("c", "2026-11-26T10:00:00Z"),
      partie("d", "2026-11-26T10:00:00Z", { victoire: false }),
      partie("e", "2026-11-26T10:00:00Z", { jeu: null }),
      partie("f", "2026-11-28T11:00:00Z"),
      partie("g", "2026-11-28T11:00:00Z"),
    ];
    expect(tempsForts(parties, (id) => journaux[id] ?? null).map((t) => t.partie)).toEqual(["f", "b", "c", "a"]);
    expect(tempsForts(parties, (id) => journaux[id] ?? null, 2).map((t) => t.partie)).toEqual(["f", "b"]);
    expect(TEMPS_FORTS_MAX).toBe(8);
  });
  it("garde les plus grosses prises, mais passe d'abord la plus tôt dans sa partie : la plus courte à recalculer", () => {
    const a = (etape: number, or: number): JournalALEcran => ({ fin: 30_000, faits: [elimination(etape, dardar, solo, or)] });
    const journaux: Record<string, JournalALEcran> = { tard: a(20_000, 90), tot: a(3_000, 50), milieu: a(8_000, 70), petite: a(1_000, 10) };
    const parties = ["tard", "tot", "milieu", "petite"].map((id) => partie(id, "2026-11-28T10:00:00Z"));
    expect(tempsForts(parties, (id) => journaux[id] ?? null, 3).map((t) => t.partie)).toEqual(["tot", "milieu", "tard"]);
  });
  it("écrit l'or en mots, sans arrondir ce qui est sous le million", () => {
    expect(orEnMots(10_179_557)).toBe("10,2 millions d'or");
    expect(orEnMots(2_000_000)).toBe("2 millions d'or");
    expect(orEnMots(1_000_000)).toBe("1 million d'or");
    expect(orEnMots(1_440_000)).toBe("1,4 million d'or");
    expect(orEnMots(1_960_000)).toBe("2 millions d'or");
    expect(orEnMots(850_312).replace(/\s/g, " ")).toBe("850 312 d'or");
  });
  it("met le lien du lecteur en écran, à l'étape du temps fort", () => {
    expect(adresseEnEcran(JEU + "dPdYkxrF1i", 13714.6)).toBe("https://gal-revoir.github.io/jeu/5004a6420d/?ecran=13714#replay-viewer=dPdYkxrF1i");
  });
});

describe("la page du lecteur en écran du hall", () => {
  const modele = `<!doctype html><html><head><meta charset="UTF-8" /><script>window.BOOTSTRAP_CONFIG = {};</script></head><body></body></html>`;
  const page = pageDuLecteur(modele, { commit: "a".repeat(40), manifeste: {}, apiHost: "/jeu/api", retour: "https://les-gaulois.github.io/revoir", notice: "/jeu/LISEZ-MOI.txt" });
  const corps = /<script>(\(function \(\) \{ var q = new URLSearchParams[\s\S]*?)<\/script>/.exec(page)?.[1] ?? "";
  const CLAN = "https://les-gaulois.github.io";

  function lancer(search: string) {
    const ecoutes: ((e: { origin: string; data: unknown }) => void)[] = [];
    const envois: unknown[][] = [];
    const minuteries = new Map<number, () => void>();
    let suivant = 1;
    const classes: string[] = [];
    const camera = { x: 0, y: 0, zoom: 1 };
    const precedente: unknown[] = [];
    const fenetre: Record<string, unknown> = {
      galLecture: (l: unknown) => precedente.push(l),
      parent: { postMessage: (...a: unknown[]) => envois.push(a) },
      setInterval: (f: () => void) => {
        minuteries.set(suivant, f);
        return suivant++;
      },
      clearInterval: (id: number) => minuteries.delete(id),
    };
    const documentFaux = { documentElement: { classList: { add: (c: string) => classes.push(c) } }, querySelector: (s: string) => (s === "replay-viewer" ? { camera } : null) };
    new Function("window", "location", "document", "addEventListener", "URLSearchParams", corps)(fenetre, { search }, documentFaux, (_: string, f: (e: { origin: string; data: unknown }) => void) => ecoutes.push(f), URLSearchParams);
    const message = (origin: string, data: unknown) => ecoutes.forEach((f) => f({ origin, data }));
    const tourner = () => [...minuteries.values()].forEach((f) => f());
    return { fenetre, envois, classes, camera, precedente, message, tourner };
  }

  /** Une partie où le joueur 2 meurt à l'étape 5000, son nom posé en (300, 120) : le jeu le garde « vivant », mais « tué par » quelqu'un ; un robot meurt juste avant lui. */
  function lecture() {
    const l = {
      frame: 0,
      totalFrames: 100,
      live: true,
      joue: false,
      vitesse: 1,
      pause() {
        l.joue = false;
      },
      play() {
        l.joue = true;
      },
      setSpeed(v: number) {
        l.vitesse = v;
      },
      seek(n: number) {
        l.frame = n;
        l.reader.players = new Map([
          [3, { isAlive: n < 4990, killedBy: n < 4990 ? null : "x" }],
          [1, { isAlive: true, killedBy: null }],
          [2, { isAlive: true, killedBy: n < 5000 ? null : "x" }],
        ]);
        return Promise.resolve();
      },
      reader: {
        header: {
          players: [
            { smallID: 1, id: "un", playerType: 0 },
            { smallID: 3, id: "robot", playerType: 1 },
            { smallID: 2, id: "deux", playerType: 0 },
          ],
        },
        names: new Map([
          ["un", { x: 10, y: 10 }],
          ["deux", { x: 300, y: 120 }],
          ["robot", { x: 5, y: 5 }],
        ]),
        players: new Map<number, { isAlive: boolean; killedBy: string | null }>(),
      },
    };
    return l;
  }
  const attendre = () => new Promise((r) => setTimeout(r, 0));

  it("ne change rien sans ?ecran", () => {
    const e = lancer("");
    const l = lecture();
    (e.fenetre.galLecture as (l: unknown) => void)(l);
    expect(e.classes).toEqual([]);
    expect(e.precedente).toEqual([l]);
  });
  it("dit qu'il a une image, attend la partie, se place avant l'exploit sur le joueur humain éliminé, et ne joue que sur la demande du site du clan", async () => {
    const e = lancer("?ecran=5000");
    expect(e.classes).toEqual(["gal-ecran"]);
    const l = lecture();
    (e.fenetre.galLecture as (l: unknown) => void)(l);
    expect(e.precedente).toEqual([l]);
    expect(e.envois).toEqual([[{ gal: "image" }, CLAN]]);
    e.tourner();
    await attendre();
    expect(e.envois).toHaveLength(1);
    // Calculée jusqu'à l'étape, mais pas vingt étapes au-delà : on attend encore.
    l.totalFrames = 5010;
    e.tourner();
    await attendre();
    expect(e.envois).toHaveLength(1);
    l.totalFrames = 9000;
    e.tourner();
    for (let i = 0; i < 10; i++) await attendre();
    expect(l.frame).toBe(5000 - ETAPES_AVANT_L_EXPLOIT);
    expect(e.camera).toEqual({ x: 300, y: 120, zoom: 1.6 });
    expect(e.envois).toEqual([
      [{ gal: "image" }, CLAN],
      [{ gal: "pret" }, CLAN],
    ]);
    expect(l.joue).toBe(false);
    e.message("https://ailleurs.example", { gal: "lecture" });
    expect(l.joue).toBe(false);
    e.message(CLAN, { gal: "lecture" });
    expect(l.joue).toBe(true);
    expect(l.vitesse).toBe(8);
    l.frame = 5000 + ETAPES_APRES_L_EXPLOIT - 1;
    e.tourner();
    expect(e.envois).toHaveLength(2);
    l.frame = 5000 + ETAPES_APRES_L_EXPLOIT;
    e.tourner();
    expect(e.envois.at(-1)).toEqual([{ gal: "fin" }, CLAN]);
    expect(l.joue).toBe(false);
    e.message(CLAN, { gal: "lecture" });
    expect(l.joue).toBe(false);
    // Toute la partie calculée : le navigateur l'a gardée, la page le dit une fois.
    l.live = false;
    e.tourner();
    e.tourner();
    expect(e.envois).toEqual([
      [{ gal: "image" }, CLAN],
      [{ gal: "pret" }, CLAN],
      [{ gal: "fin" }, CLAN],
      [{ gal: "garde" }, CLAN],
    ]);
  });
  it("joue la partie en avance rapide tant qu'elle se calcule, puis passe à l'exploit en × 8", async () => {
    const e = lancer("?ecran=5000");
    const l = lecture();
    (e.fenetre.galLecture as (l: unknown) => void)(l);
    e.message(CLAN, { gal: "lecture" });
    expect(l.joue).toBe(true);
    expect(l.vitesse).toBe(VITESSE_EN_AVANCE);
    expect(l.frame).toBe(0);
    e.message(CLAN, { gal: "pause" });
    l.pause();
    l.totalFrames = 9000;
    e.tourner();
    for (let i = 0; i < 10; i++) await attendre();
    expect(l.frame).toBe(5000 - ETAPES_AVANT_L_EXPLOIT);
    expect(l.joue).toBe(false);
    e.message(CLAN, { gal: "lecture" });
    expect(l.joue).toBe(true);
    expect(l.vitesse).toBe(8);
  });
  it("une scène qui reprend la main en cours de calcul part juste derrière le calcul", () => {
    const e = lancer("?ecran=9000");
    const l = lecture();
    (e.fenetre.galLecture as (l: unknown) => void)(l);
    l.totalFrames = 4000;
    e.message(CLAN, { gal: "lecture" });
    expect(l.frame).toBe(4000 - 1 - RECUL_EN_AVANCE);
    expect(l.vitesse).toBe(VITESSE_EN_AVANCE);
    expect(l.joue).toBe(true);
  });
  it("une partie déjà gardée par le navigateur est prête aussitôt", async () => {
    const e = lancer("?ecran=5000");
    const l = lecture();
    l.totalFrames = 7000;
    l.live = false;
    (e.fenetre.galLecture as (l: unknown) => void)(l);
    e.tourner();
    for (let i = 0; i < 10; i++) await attendre();
    e.tourner();
    expect(e.envois).toEqual([
      [{ gal: "image" }, CLAN],
      [{ gal: "pret" }, CLAN],
      [{ gal: "garde" }, CLAN],
    ]);
  });
  it("cache le classement, la frise, la fiche au survol et le bandeau en écran", () => {
    expect(page).toContain(".gal-ecran #gal-bandeau,.gal-ecran aside.absolute,.gal-ecran player-info-overlay,.gal-ecran .absolute.left-0.right-0.bottom-0{display:none!important}");
  });
});
