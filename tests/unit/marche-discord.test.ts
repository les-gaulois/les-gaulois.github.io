import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { drawnWidth, GazetteFonts, type CardText } from "../../src/lib/gazette-image";
import {
  annonceDuMarcheEnMots,
  referenceEnMots,
  cleDAnnonce,
  IMAGES_PAR_PASSAGE,
  imagesDuMarche,
  lireLeMarche,
  lireReponseDuMarche,
  ligneEnMots,
  marchePass,
  marchePayload,
  mergeMarcheStates,
  moinsCher,
  parseMarcheState,
  rattraperLeMarche,
  titreDuMarche,
  type AnnonceDuMarche,
  type ImageDuMarche,
  type LectureDuMarche,
  type MarcheSendState,
} from "../../src/lib/marche-discord";
import { accrocheDuMarche, ETIQUETTE, referenceEnCourt, marcheCard, marcheImageAlt, periodeDuMarche, renderMarcheCard, type MarcheCard } from "../../src/lib/marche-image";
import { ECRITURE_DU_MARCHE, FONDS_DU_MARCHE, peindreLaCarte, tailleDeLaCarte, type ObjetEnCarte } from "../../src/lib/carte-image";
import { COULEURS_RARETE } from "../../src/lib/achats-image";
import { EMPLACEMENTS_OBJETS, OBJETS, RARETES_DES_OBJETS } from "../../src/lib/gaulois";

const SITE = "https://x.test/";
const NOW = new Date("2026-11-19T20:30:00.000Z");
const NUMBER_SPACES = new RegExp(`[${String.fromCodePoint(0xa0, 0x202f)}]`, "g");
const plain = (text: string) => text.replace(NUMBER_SPACES, " ");

const ligne = (id: number, emplacement: string, objet: string, prix: number, extra: Record<string, unknown> = {}) => ({
  id,
  emplacement,
  objet,
  prix,
  prix_boutique: 2500,
  en_rayon: true,
  compte: 7,
  nom: "Brennos",
  discord: "brennos",
  le: "2026-11-19T20:20:00+00:00",
  ...extra,
});

const annonce = (sorte: "offre" | "demande", id: number, extra: Partial<AnnonceDuMarche> = {}): AnnonceDuMarche => ({
  sorte,
  id,
  emplacement: "tete",
  objet: "casque-or",
  nomObjet: "Casque du chevalier d'or",
  rarete: "legendaire",
  prix: 1800,
  prixBoutique: 2500,
  enRayon: true,
  compte: 7,
  nom: "Brennos",
  discord: "brennos",
  le: "2026-11-19T20:20:00.000Z",
  ...extra,
});

describe("la lecture des offres et demandes", () => {
  it("garde les lignes lisibles d'un objet payant, et compte les autres", () => {
    const lu = lireReponseDuMarche({
      ok: true,
      offres_jusqu_a: 12,
      demandes_jusqu_a: 5,
      offres: [ligne(11, "tete", "casque-or", 1800), ligne(12, "tete", "bonnet", 10), { id: 3 }],
      demandes: [ligne(5, "arme", "hache", 140, { en_rayon: false, discord: null, nom: "Gaulois n° 9" }), ligne(4, "ailleurs", "x", 10)],
    })!;
    expect(lu.offresJusquA).toBe(12);
    expect(lu.demandesJusquA).toBe(5);
    expect(lu.annonces.map(cleDAnnonce)).toEqual(["o11", "d5"]);
    expect(lu.inconnus).toBe(3);
    expect(lu.annonces[1]).toMatchObject({ sorte: "demande", nomObjet: "Hache de l'hôtel Overlook", enRayon: false, discord: null, nom: "Gaulois n° 9" });
    expect(lireReponseDuMarche({ ok: false })).toBeNull();
  });

  it("saute un cadre ou un effet du marché (29 novembre 2026) sans le compter comme inconnu", () => {
    const lu = lireReponseDuMarche({
      ok: true,
      offres_jusqu_a: 14,
      demandes_jusqu_a: 6,
      offres: [ligne(13, "cadre", "corde", 150), ligne(14, "tete", "casque-or", 1800)],
      demandes: [ligne(6, "carte", "arc-en-ciel", 120)],
    })!;
    expect(lu.annonces.map(cleDAnnonce)).toEqual(["o14"]);
    expect(lu.inconnus).toBe(0);
    expect(lu.offresJusquA).toBe(14);
  });

  it("ne lit rien sans réglage, signale une fonction absente sans fuite de clé", async () => {
    expect((await lireLeMarche(null, null, {})).etat).toBe("sans-reglage");
    const absente = await lireLeMarche(1, 1, { SUPABASE_URL: "https://p.test", SUPABASE_SECRET_KEY: "sb_secret_abcdef" }, async () => {
      throw Object.assign(new Error("Could not find the function public.annonces_du_marche"), { code: "PGRST202" });
    });
    expect(absente.etat).toBe("fonction-absente");
    const panne = await lireLeMarche(1, 1, { SUPABASE_URL: "https://p.test", SUPABASE_SECRET_KEY: "sb_secret_abcdef" }, async () => {
      throw new Error("refus pour https://p.test avec sb_secret_abcdef");
    });
    expect(panne.etat === "panne" && !panne.warning.includes("sb_secret_abcdef") && !panne.warning.includes("https://p.test")).toBe(true);
  });

  it("réunit les deux copies de l'état", () => {
    const a: MarcheSendState = { depuis: "2026-11-19T10:00:00.000Z", offres_jusqu_a: 10, demandes_jusqu_a: 3, envoyees: ["o12", "d4"], dernier_envoi: "2026-11-19T11:00:00.000Z" };
    const b: MarcheSendState = { depuis: "2026-11-19T09:00:00.000Z", offres_jusqu_a: 12, demandes_jusqu_a: 2, envoyees: ["o13"], dernier_envoi: null };
    expect(mergeMarcheStates(a, b)).toEqual({ depuis: "2026-11-19T09:00:00.000Z", offres_jusqu_a: 12, demandes_jusqu_a: 3, envoyees: ["d4", "o13"], dernier_envoi: "2026-11-19T11:00:00.000Z" });
    expect(mergeMarcheStates(null, null)).toBeNull();
    expect(parseMarcheState("pas du json").state).toBeNull();
    expect(parseMarcheState(JSON.stringify(a)).state).toEqual(a);
  });
});

describe("les mots de l'annonce", () => {
  it("dit l'objet, le prix et le prix de référence, en mots", () => {
    const image: ImageDuMarche = { sorte: "offre", nom: "Brennos", discord: "brennos", annonces: [annonce("offre", 1)] };
    expect(titreDuMarche(image, "@brennos")).toBe("@brennos vend au marché");
    expect(titreDuMarche({ ...image, sorte: "demande", annonces: [annonce("demande", 1), annonce("demande", 2)] }, "X")).toBe("X cherche 2 objets au marché");
    expect(plain(ligneEnMots(annonce("offre", 1)))).toBe("Casque du chevalier d'or (tête, rareté légendaire) : 1 800 statères, 28 % moins cher que le prix de référence de 2 500 statères");
    expect(plain(ligneEnMots(annonce("offre", 1, { prix: 2500 })))).toBe("Casque du chevalier d'or (tête, rareté légendaire) : 2 500 statères");
    expect(plain(ligneEnMots(annonce("demande", 1, { enRayon: false })))).toBe("Casque du chevalier d'or (tête, rareté légendaire) : cherché au marché, référence 2 500 statères");
    // Le prix d'une demande ne part pas sur Discord : il dirait un minimum du solde de son auteur.
    const demande: ImageDuMarche = { sorte: "demande", nom: "Brennos", discord: null, annonces: [annonce("demande", 2, { prix: 1234 })] };
    expect(plain(annonceDuMarcheEnMots(demande).join(" "))).not.toContain("1 234");
    expect(plain(JSON.stringify(marchePayload(demande, SITE, null)))).not.toContain("1 234");
    expect(referenceEnMots({ prixBoutique: null, enRayon: true })).toBe("prix de référence pas connu");
    const mots = annonceDuMarcheEnMots(image).join(" ");
    expect(mots).toContain("@brennos vend au marché.");
    expect(mots).not.toMatch(/[=÷>]/);
  });

  it("part en image avec un bouton vers le marché, ou en texte", () => {
    const image: ImageDuMarche = { sorte: "demande", nom: "Brennos", discord: null, annonces: [annonce("demande", 3)] };
    const avecImage = marchePayload(image, SITE, { alt: "x", filename: "marche-d3.png" }) as { components: { components: { url: string; label: string }[] }[] };
    expect(avecImage.components[0]!.components[0]).toMatchObject({ label: "Voir le marché", url: "https://x.test/village#marche" });
    const texte = marchePayload(image, SITE, null) as { content: string };
    expect(plain(texte.content)).toContain("**Brennos** cherche un objet au marché");
    expect(texte.content).toContain("https://x.test/village#marche");
  });
});

describe("le passage du robot", () => {
  const lu = (annonces: AnnonceDuMarche[], offres = 20, demandes = 10): (() => Promise<LectureDuMarche>) => async () => ({ etat: "lu", offresJusquA: offres, demandesJusquA: demandes, annonces, inconnus: 0 });
  const STORED: MarcheSendState = { depuis: "2026-11-19T10:00:00.000Z", offres_jusqu_a: 10, demandes_jusqu_a: 4, envoyees: [], dernier_envoi: null };

  it("au premier passage, note les numéros sans rien envoyer", async () => {
    const envois: ImageDuMarche[] = [];
    const r = await marchePass({ stored: null, lire: lu([annonce("offre", 11)]), now: NOW, send: async (i) => (envois.push(i), true), log: () => {} });
    expect(envois).toHaveLength(0);
    expect(r.state).toMatchObject({ offres_jusqu_a: 20, demandes_jusqu_a: 10, envoyees: [] });
  });

  it("envoie une image par objet, puis avance", async () => {
    const envois: ImageDuMarche[] = [];
    const annonces = [annonce("offre", 11), annonce("offre", 12), annonce("demande", 5), annonce("offre", 13, { compte: 8, nom: "Cassivel", discord: null }), annonce("offre", 9)];
    const r = await marchePass({ stored: STORED, lire: lu(annonces), now: NOW, send: async (i) => (envois.push(i), true), log: () => {} });
    expect(envois.map((i) => `${i.sorte}:${i.nom}:${i.annonces.map((a) => a.id).join(",")}`)).toEqual(["demande:Brennos:5", "offre:Brennos:11", "offre:Brennos:12", "offre:Cassivel:13"]);
    expect(r.state).toMatchObject({ offres_jusqu_a: 20, demandes_jusqu_a: 10, envoyees: [] });
    expect(r.failed).toBe(false);
  });

  it("garde ce qui est parti quand Discord refuse, et réessaie le reste", async () => {
    let n = 0;
    const r = await marchePass({ stored: STORED, lire: lu([annonce("offre", 11), annonce("demande", 5)]), now: NOW, send: async () => ++n === 1, log: () => {} });
    expect(r.failed).toBe(true);
    expect(r.state).toMatchObject({ offres_jusqu_a: 10, demandes_jusqu_a: 4, envoyees: ["d5"] });
  });

  it("n'annonce plus ce qui a plus de 48 heures, et pas plus de dix images par passage", async () => {
    const envois: ImageDuMarche[] = [];
    const vieille = annonce("offre", 11, { le: "2026-11-17T10:00:00.000Z" });
    const beaucoup = Array.from({ length: 12 }, (_, i) => annonce("offre", 30 + i, { compte: 100 + i, nom: `G${i}` }));
    const r = await marchePass({ stored: STORED, lire: lu([vieille, ...beaucoup], 45), now: NOW, send: async (i) => (envois.push(i), true), log: () => {} });
    expect(envois).toHaveLength(IMAGES_PAR_PASSAGE);
    expect(envois.some((i) => i.annonces.some((a) => a.id === 11))).toBe(false);
    // Deux images attendent : les numéros n'avancent pas, ce qui est parti est noté.
    expect(r.state?.offres_jusqu_a).toBe(10);
    expect(r.state?.envoyees).toHaveLength(IMAGES_PAR_PASSAGE);
  });

  it("reposte une fois ce qui était au marché avant le bouton « Acheter », même ancien ; un refus n'arrête pas les suivantes, une panne si", async () => {
    const vieilles = [annonce("offre", 1, { le: "2026-11-10T10:00:00.000Z" }), annonce("offre", 2), annonce("demande", 1)];
    const demandes: number[][] = [];
    const lire = async (o: number, d: number) => (demandes.push([o, d]), lu(vieilles)());
    const partis: ImageDuMarche[] = [];
    expect(await rattraperLeMarche({ lire, poster: async (i) => (partis.push(i), "poste"), log: () => {} })).toBe(true);
    expect(demandes).toEqual([[0, 0]]);
    expect(partis).toHaveLength(3);
    let n = 0;
    expect(await rattraperLeMarche({ lire, poster: async () => (++n === 1 ? "refuse" : "poste"), log: () => {} })).toBe(false);
    expect(n).toBe(3);
    n = 0;
    expect(await rattraperLeMarche({ lire, poster: async () => (++n === 2 ? "panne" : "poste"), log: () => {} })).toBe(false);
    expect(n).toBe(2);
    expect(await rattraperLeMarche({ lire: async () => ({ etat: "panne", warning: "x" }), poster: async () => "poste", log: () => {} })).toBe(false);
    // Le dessin refait, le plus récent gagne.
    expect(mergeMarcheStates({ ...STORED, dessin: 2 }, STORED)?.dessin).toBe(2);
    // Fait une fois, noté : les deux copies de l'état et les passages suivants le gardent.
    expect(mergeMarcheStates({ ...STORED, rattrape: true }, STORED)?.rattrape).toBe(true);
    const suite = await marchePass({ stored: { ...STORED, rattrape: true }, lire: lu([]), now: NOW, send: async () => true, log: () => {} });
    expect(suite.state?.rattrape).toBe(true);
    expect(parseMarcheState(JSON.stringify({ ...STORED, rattrape: true })).state?.rattrape).toBe(true);
  });

  it("ne met qu'un objet par image", () => {
    const images = imagesDuMarche(Array.from({ length: 6 }, (_, i) => annonce("demande", i + 1)));
    expect(images.map((i) => i.annonces.length)).toEqual([1, 1, 1, 1, 1, 1]);
  });
});

describe("l'image d'une annonce du marché", () => {
  const root = process.cwd();
  const fonts = new GazetteFonts(root);
  const draws = (char: string) => fonts.draws(char, "strong");
  /** Les objets qui peuvent aller au marché (payants, ni divins ni de saison), les quatre au nom le plus large dans cette police, en pixels. */
  const plusLarges = (font: "cases" | "strong") =>
    EMPLACEMENTS_OBJETS.flatMap((emplacement) =>
      Object.entries(OBJETS[emplacement])
        .filter(([, o]) => !o.gratuit && o.rarete && o.rarete !== "divin" && o.rarete !== "saison")
        .map(([objet, o]) => ({ emplacement, objet, nomObjet: o.nom, rarete: o.rarete as AnnonceDuMarche["rarete"] })),
    )
      .sort((a, b) => fonts.width(b.nomObjet, font, 10) - fonts.width(a.nomObjet, font, 10))
      .slice(0, 4);
  const cas: [string, ImageDuMarche][] = [
    ["une offre", { sorte: "offre", nom: "Brennos", discord: "brennos", annonces: [annonce("offre", 1)] }],
    ["une demande hors du rayon", { sorte: "demande", nom: "Brennos", discord: null, annonces: [annonce("demande", 1, { enRayon: false })] }],
    ["une offre, nom Discord le plus large", { sorte: "offre", nom: "Brennos", discord: "W".repeat(32), annonces: [annonce("offre", 1)] }],
    [
      "quatre offres, nom Discord large",
      { sorte: "offre", nom: "Brennos", discord: "W".repeat(32), annonces: [annonce("offre", 1), annonce("offre", 2, { emplacement: "arme", objet: "hache", nomObjet: "Hache de l'hôtel Overlook", rarete: "commun", prix: 90, prixBoutique: 100 }), annonce("offre", 3), annonce("offre", 4, { enRayon: false })] },
    ],
    ...plusLarges("cases").map((p): [string, ImageDuMarche] => [`une offre, nom d'objet le plus large : ${p.objet}`, { sorte: "offre", nom: "Brennos", discord: "brennos", annonces: [annonce("offre", 1, { ...p, prix: 99_999 })] }]),
    ["une demande, nom d'objet le plus large", { sorte: "demande", nom: "Brennos", discord: null, annonces: [annonce("demande", 1, plusLarges("cases")[0])] }],
    ["quatre offres, noms d'objets les plus larges", { sorte: "offre", nom: "Brennos", discord: "W".repeat(32), annonces: plusLarges("strong").map((p, i) => annonce("offre", i + 1, { ...p, prix: 99_999, enRayon: i !== 3 })) }],
    ["quatre demandes, noms d'objets les plus larges", { sorte: "demande", nom: "Brennos", discord: null, annonces: plusLarges("strong").map((p, i) => annonce("demande", i + 1, p)) }],
  ];
  const boiteDe = (card: MarcheCard) => ({ x: card.carte!.x, y: card.carte!.y, ...tailleDeLaCarte(card.carte!.case) });
  const cards = cas.map(([id, image]) => ({ id, image, card: marcheCard(image, SITE, fonts.width, draws) }));

  it("est assez large pour Discord, et aucun texte ne sort de l'image ni n'est coupé", () => {
    for (const { id, card } of cards) {
      expect(card.width / card.height, id).toBeGreaterThanOrEqual(1.55);
      for (const t of card.texts as CardText[]) {
        const width = drawnWidth(t, fonts.width);
        const left = t.anchor === "end" ? t.x - width : t.anchor === "middle" ? t.x - width / 2 : t.x;
        expect(plain(t.text).endsWith("…"), `${id} : ${t.text}`).toBe(false);
        expect(left, `${id} : ${t.text}`).toBeGreaterThanOrEqual(0);
        expect(left + width, `${id} : ${t.text}`).toBeLessThanOrEqual(card.width + 0.5);
        expect(t.y, `${id} : ${t.text}`).toBeLessThanOrEqual(card.height - 8);
      }
    }
  });

  it("un nom trop large passe sur deux lignes entières, à sa taille minimale ou plus ; rien ne chevauche, la rangée reste alignée", () => {
    const bords = (t: CardText) => {
      const width = drawnWidth(t, fonts.width);
      const left = t.anchor === "end" ? t.x - width : t.anchor === "middle" ? t.x - width / 2 : t.x;
      return { left, right: left + width };
    };
    // L'encre d'un texte, à peu près : ses capitales au-dessus de la ligne de base, ses jambages dessous s'il en a.
    const encre = (t: CardText) => ({ ...bords(t), top: t.y - 0.72 * t.size, bottom: t.y + (/[gjpqyQJ,;(]/.test(t.text) ? 0.2 : 0) * t.size });
    const larges = cards.filter((c) => /nom d'objet|noms d'objets/.test(c.id));
    expect(larges).toHaveLength(7);
    for (const { id, card, image } of larges) {
      const vitrines = card.carte ? [boiteDe(card)] : card.rects.filter((r) => r.cut === 18);
      for (const a of image.annonces) {
        const i = card.texts.findIndex((t, k) => `${t.text} ${card.texts[k + 1]?.text}` === a.nomObjet);
        expect(i, `${id} : ${a.nomObjet}`).toBeGreaterThanOrEqual(0);
        const [haut, bas] = [card.texts[i]!, card.texts[i + 1]!];
        expect([bas.x, bas.font, bas.size], `${id} : ${a.nomObjet}`).toEqual([haut.x, haut.font, haut.size]);
        expect(bas.y, `${id} : ${a.nomObjet}`).toBeGreaterThan(haut.y);
        expect(haut.size, `${id} : ${a.nomObjet}`).toBeGreaterThanOrEqual(image.annonces.length === 1 ? 32 : 17);
        // Les lignes d'une vitrine restent dans sa colonne.
        if (vitrines.length > 1) for (const t of [haut, bas]) expect(bords(t).right, `${id} : ${t.text}`).toBeLessThanOrEqual(vitrines.find((v) => v.x === t.x)!.x + vitrines[0]!.width + 0.5);
      }
      if (vitrines.length > 1) {
        const dessous = card.texts.filter((t) => t.y > vitrines[0]!.y + vitrines[0]!.height && t.y < card.height - 40 && !image.annonces.some((a) => a.nomObjet.startsWith(t.text) || a.nomObjet.endsWith(t.text)));
        expect(new Set(dessous.map((t) => t.y)).size, id).toBe(2);
      }
      const contenu = card.texts.filter((t) => t.y > (card.carte ? 240 : vitrines[0]!.y));
      for (const [k, a] of contenu.entries()) {
        for (const b of contenu.slice(k + 1)) {
          const [p, q] = [encre(a), encre(b)];
          expect(p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom, `${id} : ${a.text} / ${b.text}`).toBe(false);
        }
        // Rien n'entre dans une vitrine.
        for (const v of vitrines) expect(encre(a).bottom > v.y && encre(a).top < v.y + v.height && bords(a).right > v.x && bords(a).left < v.x + v.width, `${id} : ${a.text}`).toBe(false);
      }
    }
  });

  it("n'écrit jamais le prix d'une demande", () => {
    const { card } = cards[1]!;
    expect(card.texts.some((t) => plain(t.text).includes("1 800"))).toBe(false);
    // Le prix de référence, lui, se dit : celui de la rareté, le même pour tous.
    expect(card.texts.some((t) => plain(t.text).includes("2 500"))).toBe(true);
  });

  it("pose chaque objet dans sa vitrine", () => {
    for (const { id, card, image } of cards) {
      // Un objet seul : sa carte du jeu, entière dans l'image, et le statère à côté du prix d'une offre ; pas de vitrine.
      const seul = image.annonces.length === 1;
      expect(card.dessins, id).toHaveLength(seul ? (image.sorte === "offre" ? 1 : 0) : image.annonces.length);
      expect(card.rects.filter((r) => r.cut === 18), id).toHaveLength(seul ? 0 : image.annonces.length);
      expect((card.carte?.objet as ObjetEnCarte | undefined)?.objet, id).toBe(seul ? image.annonces[0]!.objet : undefined);
      if (card.carte) expect(boiteDe(card), id).toMatchObject({ y: 36, width: 420, height: 588 });
    }
  });

  it("dit la référence en court, l'accroche et la période", () => {
    expect(plain(referenceEnCourt({ prixBoutique: 2500, enRayon: true }))).toBe("Référence : 2 500");
    expect(plain(referenceEnCourt({ prixBoutique: 2500, enRayon: false }))).toBe("Référence : 2 500");
    expect(accrocheDuMarche(cas[3]![1])).toBe("Vend 4 objets au marché");
    expect(periodeDuMarche([{ le: "2026-11-19T20:20:00.000Z" }])).toBe("Le 19 novembre 2026 à 21 h 20");
    expect(marcheImageAlt(cas[0]![1])).toContain("vend au marché");
  });

  it("dit de combien une offre est moins chère, sans jamais gonfler, et rien au prix de référence", () => {
    const de = (prix: number, prixBoutique: number | null = 250, sorte: "offre" | "demande" = "offre") => moinsCher({ sorte, prix, prixBoutique });
    expect([de(220), de(125), de(1), de(249), de(248), de(250), de(300), de(100, null), de(100, 250, "demande")]).toEqual([12, 50, 99, null, null, null, null, null, null]);
    expect(de(167)).toBe(33);
    const textes = (prix: number, prixBoutique: number | null = 2500) => marcheCard({ sorte: "offre", nom: "B", discord: null, annonces: [annonce("offre", 1, { prix, prixBoutique })] }, SITE, fonts.width, draws).texts.map((t) => plain(t.text));
    expect(textes(1800)).toEqual(expect.arrayContaining(["28 % moins cher", "que le prix de référence, 2 500"]));
    for (const t of [textes(2500), textes(1800, null), textes(1800)]) expect(t.join(" ")).not.toMatch(/plafond/i);
    for (const t of [textes(2500), textes(1800, null)]) expect(t.join(" ")).not.toContain("moins cher");
  });

  it("prend le fond de la rareté, chaque texte lisible dessus, l'étiquette et la pièce hors du pied et de la vitrine", () => {
    const lum = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
    const contraste = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    for (const fond of Object.values(FONDS_DU_MARCHE)) expect(contraste(ECRITURE_DU_MARCHE, fond.haut)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(ETIQUETTE.texte, ETIQUETTE.fond)).toBeGreaterThanOrEqual(4.5);
    for (const { id, card, image } of cards) {
      expect(card.fond, id).toEqual(image.annonces.length === 1 ? FONDS_DU_MARCHE[image.annonces[0]!.rarete] : undefined);
      if (!card.fond) continue;
      for (const t of card.texts) expect(["#FFFFFF", ECRITURE_DU_MARCHE, ETIQUETTE.texte], `${id} : ${t.text}`).toContain(t.color);
      const boite = boiteDe(card);
      // Aucun texte, même de l'en-tête, ne passe sous la carte.
      for (const t of card.texts) expect(t.x + (t.anchor === "end" ? 0 : drawnWidth(t, fonts.width)), `${id} : ${t.text}`).toBeLessThanOrEqual(boite.x);
      const pied = card.height - 24 - 24;
      for (const r of card.rects.filter((x) => x.color === ETIQUETTE.fond)) expect(r.y + r.height, id).toBeLessThanOrEqual(pied);
      if (image.sorte !== "offre") continue;
      const piece = card.dessins[0]!;
      const cote = piece.decor.largeur * piece.echelle;
      expect(piece.x + cote, id).toBeLessThanOrEqual(boite.x);
      expect(piece.y + cote, id).toBeLessThanOrEqual(pied);
      const etiquette = card.rects.find((r) => r.color === ETIQUETTE.fond);
      if (etiquette && piece.x < etiquette.x + etiquette.width) expect(piece.y + cote, id).toBeLessThanOrEqual(etiquette.y);
    }
  });

  it("la rareté se lit aussi à la forme : autant de carrés pleins que son rang, sur cinq (six pour le divin), dans le coin de chaque vitrine", () => {
    for (const { id, card, image } of cards) {
      const vitrines = card.rects.filter((r) => r.cut === 18);
      // Un objet seul a sa carte du jeu, avec l'icône de sa rareté, au lieu d'une vitrine.
      expect(vitrines, id).toHaveLength(image.annonces.length === 1 ? 0 : image.annonces.length);
      vitrines.forEach((v, i) => {
        const { rarete } = image.annonces[i]!;
        const coin = card.rects.filter((r) => r !== v && r.x >= v.x && r.x + r.width <= v.x + v.width / 2 && r.y >= v.y && r.y + r.height <= v.y + 24 && r.width === r.height);
        expect(coin, id).toHaveLength(Math.max(5, RARETES_DES_OBJETS[rarete].rang));
        expect(coin.filter((r) => !r.stroke && r.color === COULEURS_RARETE[rarete].bord), id).toHaveLength(RARETES_DES_OBJETS[rarete].rang);
      });
    }
  });

  it("se dessine en PNG de 1 200 sur 660", async () => {
    for (const i of [0, 1, 3]) {
      const meta = await sharp(await renderMarcheCard(cards[i]!.card, fonts, root)).metadata();
      expect([meta.width, meta.height]).toEqual([1200, 660]);
    }
  });

  it("peint la carte de chaque rareté, pleine jusqu'aux bords, l'objet dessus, et le plus long nom du catalogue", async () => {
    const tous = EMPLACEMENTS_OBJETS.flatMap((emplacement) => Object.entries(OBJETS[emplacement] as Record<string, { nom: string; rarete?: string; gratuit?: boolean }>).map(([objet, o]) => ({ emplacement, objet, nom: o.nom, rarete: o.rarete, gratuit: o.gratuit })));
    const vendables = tous.filter((o) => !o.gratuit && o.rarete && o.rarete !== "divin" && o.rarete !== "saison");
    const parRarete = ["commun", "peu-commun", "epique", "mystique", "legendaire"].map((r) => vendables.find((o) => o.rarete === r)!);
    const long = [...vendables].sort((a, b) => fonts.width(b.nom, "carte", 10) - fonts.width(a.nom, "carte", 10))[0]!;
    for (const o of [...parRarete, long]) {
      const { data, info } = await sharp(await peindreLaCarte(o as Parameters<typeof peindreLaCarte>[0], 2, fonts)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      expect([info.width, info.height], o.nom).toEqual([140, 196]);
      const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
      expect([alpha(0, 0), alpha(70, 1), alpha(70, 98), alpha(70, 194)], o.nom).toEqual([0, 255, 255, 255]);
      const couleurs = new Set<number>();
      for (let i = 0; i < data.length; i += 4) couleurs.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
      expect(couleurs.size, o.nom).toBeGreaterThan(30);
    }
  });
});
