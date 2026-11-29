/**
 * Les bombes au rejeu, pour le programme de rejeu (`entree.ts`) : les bombes lancées, notées au journal « Entre Gaulois »
 * (`bombesLancees`), et le compte des cases ennemies détruites (`Artillerie`). Dans leur propre fichier pour être essayés
 * sans le moteur du jeu (tests/unit/artillerie-rejeu.test.ts). Construit avec lui, comme lui : rien du site
 * n'est importé ici. Le moteur est reconstruit quand ce fichier change (`versionDeLEntree`, scripts/rejeu-commun.ts).
 *
 * Ce que le moteur d'OpenFront fait d'une bombe (https://github.com/openfrontio/OpenFrontIO, AGPL-3.0, © OpenFront and
 * Contributors), lu le 29 novembre 2026 sans en reprendre de code : `NukeExecution.detonate` (packages/engine/src/execution/)
 * rend à personne les cases des joueurs dans son rayon (`relinquish`), marque la bombe arrivée (`setReachedTarget`) puis la
 * retire, et compte une bombe arrivée dans les stats (`bombLand`) ; une bombe abattue par un SAM est retirée sans exploser ;
 * une MIRV se sépare en ogives (`MIRV Warhead`), qui explosent chacune.
 */

/**
 * Les bombes qui détruisent des cases en explosant, dans les noms du moteur : la MIRV ne fait que se séparer en ogives, et
 * chaque ogive explose. Leurs cases dans les stats de la fiche, où la deuxième compte les bombes arrivées (`bombLand`).
 */
const BOMBES_QUI_EXPLOSENT = ["Atom Bomb", "Hydrogen Bomb", "MIRV Warhead"];
const EXPLOSIONS_DE_LA_FICHE = ["abomb", "hbomb", "mirvw"];
/** Les bombes dont le lancement est noté au journal, dans les noms du moteur et l'ordre de `BOMBES` (journal-ecran.ts) : la MIRV, pas ses ogives. */
export const BOMBES_NOTEES = ["Atom Bomb", "Hydrogen Bomb", "MIRV"];
const GENRES_SUIVIS = new Set([...BOMBES_QUI_EXPLOSENT, ...BOMBES_NOTEES]);

/**
 * Les bombes encore dans le jeu à cette étape, en une seule lecture, partagée par le journal et le compte des cases. Les
 * unités de chaque joueur, lues dans sa propre liste : celle du jeu entier se recopie à chaque appel, et sa liste par
 * genre se refait dès qu'une unité change, presque à chaque étape. Deux lectures complètes par étape allongeaient
 * nettement le rejeu (mesuré le 29 novembre 2026).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function bombesEnJeu(jeu: any): any[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bombes: any[] = [];
  for (const joueur of jeu.allPlayers()) {
    if (typeof joueur?.units !== "function") continue;
    for (const u of joueur.units()) if (GENRES_SUIVIS.has(u.type())) bombes.push(u);
  }
  return bombes;
}

/**
 * Les bombes parties depuis l'étape d'avant, lues dans l'état du jeu (`units()`) : le moteur ne les annonce plus dans
 * `updates[Unit]`, qu'il donne en tableau compact depuis l'automne 2026 (le journal n'en voyait plus aucune, vu le
 * 29 novembre 2026). Pour chacune : le petit numéro du lanceur, celui du joueur qui tient la case visée au moment du
 * lancement (0 : personne), et son genre (rang dans `BOMBES_NOTEES`). `vues` : les numéros déjà notés, complété ici.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function bombesLancees(jeu: any, vues: Set<number>, bombes: readonly any[] = bombesEnJeu(jeu)): { lanceur: number; cible: number; genre: number }[] {
  const parties: { lanceur: number; cible: number; genre: number }[] = [];
  for (const u of bombes) {
    const genre = BOMBES_NOTEES.indexOf(u.type());
    if (genre < 0 || !u.isActive() || vues.has(u.id())) continue;
    vues.add(u.id());
    let cible = 0;
    try {
      const visee = u.targetTile?.();
      if (typeof visee === "number") cible = Number(jeu.ownerID(visee));
    } catch {
      cible = 0;
    }
    parties.push({ lanceur: Number(u.owner().smallID()), cible, genre });
  }
  return parties;
}
/**
 * Les cases ennemies détruites par les bombes de chaque joueur (idée d'un membre retenue au conseil, 29 novembre 2026 : le
 * rôle « Artilleur », pour celui qui a « explosé le plus de territoire ennemi à l'aide d'atom, d'hydro et de MIRV »). Le
 * moteur ne les annonce pas : à chaque étape, il annonce les cases qui ont changé (`packedTileUpdates`), et le rejeu suit
 * les bombes en vol dans l'état du jeu (`units()`) ; une bombe qui disparaît après avoir atteint sa cible (`reachedTarget()`)
 * a explosé à cette étape, une bombe abattue par un SAM disparaît sans l'avoir atteinte. Les annonces d'unités ne servent
 * pas : le moteur les donne en tableau compact depuis l'automne 2026 (`packedUnitUpdates`), à un format qui change avec lui.
 * Une case qu'un joueur tenait à l'étape d'avant, à personne après l'étape, dans le rayon d'une bombe qui explose à cette
 * étape (`nukeMagnitudes`), a été rendue par l'explosion (`relinquish` de `NukeExecution`) : elle compte pour le lanceur si elle n'était ni à lui ni à son
 * équipe ; deux bombes à la même étape, la plus proche. Le compte n'est gardé que s'il se vérifie : à la fin, chaque case
 * suivie a le propriétaire que le moteur lui donne, et chaque joueur humain a fait exploser autant de bombes que la fiche de
 * la partie en compte. Sinon, rien : ce n'est pas zéro.
 */
export class Artillerie {
  private readonly proprios: Uint16Array;
  private readonly detruites = new Map<number, number>();
  private readonly explosions = new Map<number, number>();
  /** Les bombes vues en vol, par numéro : l'objet du moteur, qui garde son état une fois retiré du jeu. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private readonly enVol = new Map<number, any>();
  private readonly equipes = new Map<number, unknown>();
  private valable = true;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private readonly jeu: any) {
    this.proprios = new Uint16Array(jeu.width() * jeu.height());
    this.parcourir((ref) => {
      this.proprios[ref] = jeu.ownerID(ref);
      return true;
    });
  }

  /** Chaque case de la carte ; `false` d'une case : arrêt. Une case hors du tableau rend le compte invalide. */
  private parcourir(faire: (ref: number) => boolean): boolean {
    for (let y = 0; y < this.jeu.height(); y++) {
      for (let x = 0; x < this.jeu.width(); x++) {
        const ref = this.jeu.ref(x, y);
        if (!Number.isInteger(ref) || ref < 0 || ref >= this.proprios.length) return (this.valable = false);
        if (!faire(ref)) return false;
      }
    }
    return true;
  }

  private equipe(n: number): unknown {
    if (!this.equipes.has(n)) {
      let e: unknown = null;
      try {
        e = this.jeu.playerBySmallID(n)?.team?.() ?? null;
      } catch {
        e = null;
      }
      this.equipes.set(n, e);
    }
    return this.equipes.get(n);
  }

  /** Une étape du moteur, une fois jouée : ses bombes arrivées, puis ses cases changées. `bombes` : celles du jeu à cette étape. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  noter(gu: any, bombes?: readonly any[]) {
    if (!this.valable) return;
    try {
      // Les bombes vues en vol qui ne sont plus dans le jeu : arrivées, elles ont explosé à cette étape.
      const boum: { lanceur: number; x: number; y: number; r2: number }[] = [];
      for (const [id, u] of this.enVol) {
        if (u.isActive()) continue;
        this.enVol.delete(id);
        if (u.reachedTarget() !== true) continue;
        const lanceur = Number(u.owner().smallID());
        this.explosions.set(lanceur, (this.explosions.get(lanceur) ?? 0) + 1);
        const cible = u.targetTile?.();
        const centre = typeof cible === "number" ? cible : u.tile();
        const rayon = Number(this.jeu.config().nukeMagnitudes(u.type())?.outer);
        if (typeof centre !== "number" || !Number.isFinite(rayon)) {
          this.valable = false;
          return;
        }
        boum.push({ lanceur, x: this.jeu.x(centre), y: this.jeu.y(centre), r2: rayon * rayon });
      }
      // Les bombes parties à cette étape, parmi celles du jeu (`bombesEnJeu`, lu sans filtre : sa forme change avec le jeu).
      for (const u of bombes ?? bombesEnJeu(this.jeu)) if (BOMBES_QUI_EXPLOSENT.includes(u.type()) && u.isActive() && !this.enVol.has(u.id())) this.enVol.set(u.id(), u);
      const changee = (ref: number) => {
        const avant = this.proprios[ref];
        if (avant === undefined) {
          this.valable = false;
          return;
        }
        const apres = this.jeu.ownerID(ref);
        this.proprios[ref] = apres;
        if (avant === 0 || apres !== 0 || boum.length === 0) return;
        const x = this.jeu.x(ref);
        const y = this.jeu.y(ref);
        let proche: (typeof boum)[number] | null = null;
        let distance = Infinity;
        for (const b of boum) {
          const d = (b.x - x) ** 2 + (b.y - y) ** 2;
          if (d <= b.r2 && d < distance) {
            distance = d;
            proche = b;
          }
        }
        if (!proche || avant === proche.lanceur) return;
        const equipe = this.equipe(proche.lanceur);
        if (equipe !== null && equipe === this.equipe(avant)) return;
        this.detruites.set(proche.lanceur, (this.detruites.get(proche.lanceur) ?? 0) + 1);
      };
      const paquet = gu.packedTileUpdates;
      // Selon la version du jeu : des paires [case, état], ou la case et son état dans un seul entier de 64 bits.
      if (paquet instanceof Uint32Array) for (let i = 0; i + 1 < paquet.length; i += 2) changee(paquet[i]!);
      else if (paquet instanceof BigUint64Array) for (const v of paquet) changee(Number(v >> 16n));
      else if (paquet !== undefined && paquet !== null) this.valable = false;
    } catch {
      this.valable = false;
    }
  }

  /** `[petit numéro du lanceur, cases]`, seulement s'il en a détruit ; `undefined` : le compte ne se vérifie pas. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resultat(fiche: any): [number, number][] | undefined {
    try {
      if (!this.valable || !this.parcourir((ref) => this.proprios[ref] === this.jeu.ownerID(ref))) return undefined;
      const stats = new Map<unknown, unknown>(fiche.info.players.map((p: { clientID?: unknown; stats?: unknown }) => [p.clientID, p.stats]));
      for (const p of this.jeu.allPlayers()) {
        const client = p.clientID();
        if (!client) continue;
        const s = stats.get(client) as { bombs?: Record<string, unknown[]> } | null | undefined;
        const arrivees = EXPLOSIONS_DE_LA_FICHE.reduce((t, k) => t + Number(s?.bombs?.[k]?.[1] ?? 0), 0);
        if (!Number.isSafeInteger(arrivees) || arrivees !== (this.explosions.get(p.smallID()) ?? 0)) return undefined;
      }
      return [...this.detruites].filter(([, cases]) => cases > 0).sort((a, b) => a[0] - b[0]);
    } catch {
      return undefined;
    }
  }
}
