/**
 * Les sons de « La main de Gaulois » (29 novembre 2026, demande du pilote : « des sons uniques pour chaque effet, de vrais
 * sons complexes : le son du jeu est très important dans l'immersion »). Tout est fait dans la page par Web Audio, sans
 * fichier ni licence : des voix superposées (tambours, cuivres, cloches à partiels, voix à formants, synthèse FM, bruits
 * filtrés, crépitements, distorsion), une salle (réverbération) et un écho partagés, un compresseur en sortie.
 *
 * - Un son par famille d'effet de carte (le croquant de la cuisine, l'enclume de la forge, le gong de bronze, la vague, le
 *   meuh, l'explosion…), un par emplacement pour une carte sans famille, un éclat de plus quand la condition tient, et une
 *   note qui monte à chaque maillon de la chaîne (la gamme de ré, celle des sons du jeu).
 * - Les combinaisons, le combo et ses trois niveaux, les pièges (pour toi, contre toi), la farce des Drôles, le coup, la
 *   mêlée, l'usure, le pillage, le front de chaque manche, la fin du duel, et les gestes de la main.
 *
 * Ils suivent le seul réglage du son du jeu (`sonVoulu` de `src/lib/jeu/sons.ts`), pas la pause des animations, comme tous
 * les sons du jeu. Un son ne part qu'après un geste (`reveillerLesSons`). `rendre` joue une recette dans n'importe quel
 * contexte audio (un `OfflineAudioContext` pour l'écouter en fichier). Rien ne change une valeur du jeu.
 */
import { preparerLeSon, sonVoulu } from "../../../lib/jeu/sons";

/* ---------- Le studio : la sortie, la salle, l'écho ---------- */

interface Studio {
  ac: BaseAudioContext;
  /** La voie directe, la salle (réverbération) et l'écho, tous vers le compresseur. */
  sec: AudioNode;
  salle: AudioNode;
  echo: AudioNode;
  blanc: AudioBuffer;
  brun: AudioBuffer;
}

function monterLeStudio(ac: BaseAudioContext): Studio {
  const n = ac.sampleRate;
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 8;
  comp.ratio.value = 5;
  comp.attack.value = 0.004;
  comp.release.value = 0.2;
  const sortie = ac.createGain();
  sortie.gain.value = 1.1;
  comp.connect(sortie).connect(ac.destination);
  const sec = ac.createGain();
  sec.connect(comp);
  // La salle : une queue de 2,4 s, un peu sombre, de deux canaux un peu différents.
  const conv = ac.createConvolver();
  const ir = ac.createBuffer(2, Math.floor(n * 2.4), n);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let m = 0;
    for (let i = 0; i < d.length; i++) {
      m += (Math.random() * 2 - 1 - m) * 0.35;
      d[i] = m * Math.pow(1 - i / d.length, 2.6);
    }
  }
  conv.buffer = ir;
  const salle = ac.createGain();
  const retourSalle = ac.createGain();
  retourSalle.gain.value = 0.32;
  salle.connect(conv).connect(retourSalle).connect(comp);
  // L'écho : 0,19 s, adouci à chaque retour.
  const echo = ac.createGain();
  const delai = ac.createDelay(1);
  delai.delayTime.value = 0.19;
  const boucle = ac.createGain();
  boucle.gain.value = 0.32;
  const doux = ac.createBiquadFilter();
  doux.type = "lowpass";
  doux.frequency.value = 2600;
  const retourEcho = ac.createGain();
  retourEcho.gain.value = 0.22;
  echo.connect(delai).connect(doux).connect(boucle).connect(delai);
  doux.connect(retourEcho).connect(comp);
  // Les bruits : blanc, et brun (grave, pour les explosions et les grondements).
  const blanc = ac.createBuffer(1, n * 2, n);
  const brun = ac.createBuffer(1, n * 2, n);
  const db = blanc.getChannelData(0), dr = brun.getChannelData(0);
  let b = 0;
  for (let i = 0; i < db.length; i++) {
    const w = Math.random() * 2 - 1;
    db[i] = w;
    b = (b + 0.02 * w) / 1.02;
    dr[i] = b * 3.5;
  }
  return { ac, sec, salle, echo, blanc, brun };
}

let studio: Studio | null = null;
/** Le studio du jeu en direct, s'il existe et que le son est voulu. */
function enDirect(): Studio | null {
  if (!sonVoulu() || !studio) return null;
  const ac = studio.ac as AudioContext;
  if (ac.state === "closed") return null;
  if (ac.state !== "running") {
    ac.resume().catch(() => undefined);
    return null;
  }
  return studio;
}
/** Réveille les sons : à chaque geste du visiteur (appui, touche), sur le contexte audio du jeu. */
export function reveillerLesSons(): void {
  if (!sonVoulu()) return;
  const ac = preparerLeSon();
  if (!ac || ac.state === "closed") return;
  if (!studio || studio.ac !== ac) studio = monterLeStudio(ac);
  if (ac.state !== "running") ac.resume().catch(() => undefined);
}

/* ---------- Les briques ---------- */

const A = (x: number): number => Math.max(0.0001, x);
const hasard = (a: number, b: number): number => a + Math.random() * (b - a);
/** Les sends d'une voix : directe, salle, écho. */
interface Envoi { salle?: number; echo?: number }
function brancher(s: Studio, n: AudioNode, e: Envoi = {}): void {
  n.connect(s.sec);
  if (e.salle) {
    const g = s.ac.createGain();
    g.gain.value = e.salle;
    n.connect(g).connect(s.salle);
  }
  if (e.echo) {
    const g = s.ac.createGain();
    g.gain.value = e.echo;
    n.connect(g).connect(s.echo);
  }
}
/** Une enveloppe : attaque, tenue, chute exponentielle. */
function enveloppe(g: GainNode, t: number, vol: number, att: number, duree: number, tenue = 0): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(A(vol), t + Math.max(0.001, att));
  if (tenue > 0) g.gain.setValueAtTime(A(vol), t + att + tenue);
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(att + tenue + 0.01, duree));
}
interface Ton {
  type?: OscillatorType;
  f: number;
  f1?: number;
  /** Le moment de la glissade (par défaut toute la durée). */
  glisse?: number;
  t?: number;
  duree: number;
  vol: number;
  att?: number;
  tenue?: number;
  /** Vibrato : vitesse (Hz) et profondeur (Hz). */
  vib?: [number, number];
  /** Un filtre passe-bas, et son ouverture (de f à f1). */
  bas?: [number, number];
  envoi?: Envoi;
  vers?: AudioNode;
}
function ton(s: Studio, o: Ton): void {
  const ac = s.ac, t = ac.currentTime + (o.t ?? 0);
  const osc = ac.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(A(o.f1), t + (o.glisse ?? o.duree));
  if (o.vib) {
    const lfo = ac.createOscillator(), prof = ac.createGain();
    lfo.frequency.value = o.vib[0];
    prof.gain.value = o.vib[1];
    lfo.connect(prof).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + o.duree + 0.05);
  }
  const g = ac.createGain();
  enveloppe(g, t, o.vol, o.att ?? 0.005, o.duree, o.tenue);
  if (o.bas) {
    const fl = ac.createBiquadFilter();
    fl.type = "lowpass";
    fl.Q.value = 2;
    fl.frequency.setValueAtTime(o.bas[0], t);
    fl.frequency.exponentialRampToValueAtTime(A(o.bas[1]), t + o.duree * 0.6);
    osc.connect(fl).connect(g);
  } else osc.connect(g);
  if (o.vers) g.connect(o.vers);
  else brancher(s, g, o.envoi);
  osc.start(t);
  osc.stop(t + o.duree + 0.05);
}
interface Bruit {
  t?: number;
  duree: number;
  vol: number;
  type?: BiquadFilterType;
  f: number;
  f1?: number;
  q?: number;
  att?: number;
  brun?: boolean;
  envoi?: Envoi;
  /** Hachage : le bruit s'allume et s'éteint à ce rythme (Hz). */
  hache?: number;
  vers?: AudioNode;
}
function bruit(s: Studio, o: Bruit): void {
  const ac = s.ac, t = ac.currentTime + (o.t ?? 0);
  const src = ac.createBufferSource();
  src.buffer = o.brun ? s.brun : s.blanc;
  src.loop = true;
  const fl = ac.createBiquadFilter();
  fl.type = o.type ?? "bandpass";
  fl.Q.value = o.q ?? 1;
  fl.frequency.setValueAtTime(o.f, t);
  if (o.f1 !== undefined) fl.frequency.exponentialRampToValueAtTime(A(o.f1), t + o.duree);
  const g = ac.createGain();
  enveloppe(g, t, o.vol, o.att ?? 0.003, o.duree);
  src.connect(fl).connect(g);
  let fin: AudioNode = g;
  if (o.hache) {
    const h = ac.createGain(), lfo = ac.createOscillator(), prof = ac.createGain();
    h.gain.value = 0.5;
    lfo.type = "square";
    lfo.frequency.value = o.hache;
    prof.gain.value = 0.5;
    lfo.connect(prof).connect(h.gain);
    lfo.start(t);
    lfo.stop(t + o.duree + 0.05);
    g.connect(h);
    fin = h;
  }
  if (o.vers) fin.connect(o.vers);
  else brancher(s, fin, o.envoi);
  src.start(t, Math.random());
  src.stop(t + o.duree + 0.05);
}
/** Une cloche, une enclume, un gong : des partiels inharmoniques, les aigus s'éteignent plus vite. */
function cloche(s: Studio, f: number, t: number, duree: number, vol: number, partiels: readonly [number, number][], envoi: Envoi = { salle: 0.5 }): void {
  partiels.forEach(([r, a], i) => ton(s, { f: f * r, t, duree: duree / (1 + i * 0.35), vol: vol * a, att: 0.002, envoi }));
}
/** Une voix FM : la porteuse, modulée par un rapport de sa fréquence, d'un indice qui retombe. */
function fm(s: Studio, f: number, t0: number, duree: number, vol: number, rapport: number, indice: number, envoi: Envoi = { salle: 0.3 }): void {
  const ac = s.ac, t = ac.currentTime + t0;
  const p = ac.createOscillator(), m = ac.createOscillator(), pm = ac.createGain(), g = ac.createGain();
  p.frequency.value = f;
  m.frequency.value = f * rapport;
  pm.gain.setValueAtTime(f * indice, t);
  pm.gain.exponentialRampToValueAtTime(A(f * indice * 0.08), t + duree);
  m.connect(pm).connect(p.frequency);
  enveloppe(g, t, vol, 0.002, duree);
  p.connect(g);
  brancher(s, g, envoi);
  p.start(t);
  m.start(t);
  p.stop(t + duree + 0.05);
  m.stop(t + duree + 0.05);
}
/** Un cuivre : deux dents de scie un peu désaccordées, un filtre qui s'ouvre au souffle, un léger vibrato. */
function cuivre(s: Studio, f: number, t: number, duree: number, vol: number, envoi: Envoi = { salle: 0.45 }): void {
  for (const d of [-6, 6]) {
    ton(s, { type: "sawtooth", f: f * Math.pow(2, d / 1200) * 0.97, f1: f * Math.pow(2, d / 1200), glisse: 0.05, t, duree, vol: vol / 2, att: 0.04, tenue: Math.max(0, duree - 0.25), vib: [5.2, f * 0.006], bas: [500, 1400 + f * 2.5], envoi });
  }
}
/** Une voix : une dent de scie à travers les formants d'une voyelle (fréquence, finesse, gain). */
function voix(s: Studio, o: { f: number; f1?: number; t?: number; duree: number; vol: number; formants: readonly [number, number, number][]; vib?: [number, number]; envoi?: Envoi }): void {
  const ac = s.ac, t = ac.currentTime + (o.t ?? 0);
  const src = ac.createOscillator();
  src.type = "sawtooth";
  src.frequency.setValueAtTime(o.f, t);
  if (o.f1 !== undefined) src.frequency.exponentialRampToValueAtTime(A(o.f1), t + o.duree);
  if (o.vib) {
    const lfo = ac.createOscillator(), prof = ac.createGain();
    lfo.frequency.value = o.vib[0];
    prof.gain.value = o.vib[1];
    lfo.connect(prof).connect(src.frequency);
    lfo.start(t);
    lfo.stop(t + o.duree + 0.05);
  }
  const g = ac.createGain();
  enveloppe(g, t, o.vol, 0.04, o.duree, o.duree * 0.4);
  for (const [f, q, a] of o.formants) {
    const fl = ac.createBiquadFilter(), ga = ac.createGain();
    fl.type = "bandpass";
    fl.frequency.value = f;
    fl.Q.value = q;
    ga.gain.value = a;
    src.connect(fl).connect(ga).connect(g);
  }
  brancher(s, g, o.envoi ?? { salle: 0.35 });
  src.start(t);
  src.stop(t + o.duree + 0.05);
}
/** Un crépitement : `n` petits claquements au hasard (étincelles, confettis, braises, débris). */
function crepite(s: Studio, t: number, duree: number, n: number, f: number, vol: number, envoi: Envoi = { salle: 0.2 }): void {
  for (let i = 0; i < n; i++) bruit(s, { t: t + Math.random() * duree, duree: 0.012 + Math.random() * 0.02, vol: vol * hasard(0.4, 1), type: "bandpass", f: f * hasard(0.7, 1.4), q: 3, envoi });
}
/** La grosse caisse, la caisse claire, le tom. */
function caisse(s: Studio, t: number, vol: number, f = 70): void {
  ton(s, { f: f * 2.4, f1: f, glisse: 0.07, t, duree: 0.45, vol, att: 0.002, envoi: { salle: 0.25 } });
  bruit(s, { t, duree: 0.06, vol: vol * 0.4, type: "lowpass", f: 900, f1: 150 });
}
function claire(s: Studio, t: number, vol: number): void {
  bruit(s, { t, duree: 0.16, vol, type: "highpass", f: 1800, q: 0.7, envoi: { salle: 0.3 } });
  ton(s, { type: "triangle", f: 220, f1: 160, t, duree: 0.08, vol: vol * 0.7, att: 0.002 });
}
function tom(s: Studio, t: number, vol: number, f = 120): void {
  ton(s, { f: f * 1.6, f1: f, glisse: 0.1, t, duree: 0.5, vol, att: 0.003, envoi: { salle: 0.35 } });
  bruit(s, { t, duree: 0.05, vol: vol * 0.3, type: "lowpass", f: 700 });
}
/** Une distorsion, pour le grondement, l'explosion et le cri de la bête. */
function sature(s: Studio, k: number): WaveShaperNode {
  const w = s.ac.createWaveShaper(), n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    c[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  w.curve = c;
  w.oversample = "2x";
  return w;
}

/* ---------- Les notes : la gamme de ré, celle des sons du jeu ---------- */

const RE2 = 73.42, LA2 = 110, RE3 = 146.83, FAD3 = 185, LA3 = 220, RE4 = 293.66, MI4 = 329.63, FAD4 = 369.99, SOL4 = 392, LA4 = 440;
const SI4 = 493.88, RE5 = 587.33, MI5 = 659.25, FAD5 = 739.99, LA5 = 880, RE6 = 1174.66, DO5 = 523.25, FA4 = 349.23, FA3 = 174.61;
/** La chaîne : une note de plus en plus haute à chaque maillon (pentatonique de ré). */
const ECHELLE = [RE4, MI4, FAD4, LA4, SI4, RE5, MI5, FAD5, LA5, 987.77, RE6] as const;
/** Les voyelles : formants (fréquence, finesse, gain). */
const OU: readonly [number, number, number][] = [[320, 7, 1], [800, 9, 0.45], [2300, 12, 0.15]];
const A_: readonly [number, number, number][] = [[800, 6, 1], [1200, 8, 0.6], [2600, 10, 0.2]];
const I_: readonly [number, number, number][] = [[300, 8, 1], [2300, 10, 0.5], [3000, 12, 0.3]];
const EU: readonly [number, number, number][] = [[400, 6, 1], [1400, 8, 0.4], [2400, 12, 0.18]];
const M_: readonly [number, number, number][] = [[250, 6, 1], [900, 8, 0.25], [2200, 10, 0.08]];

/* ---------- Les familles : un son pour chaque effet de carte ---------- */

const FAMILLES: Readonly<Record<string, (s: Studio) => void>> = {
  /** MIAM : trois bouchées qui croquent, puis un « mmm » content. */
  cuisine: (s) => {
    for (const t of [0, 0.14, 0.27]) {
      bruit(s, { t, duree: 0.07, vol: 0.22, type: "bandpass", f: hasard(2200, 3000), f1: 1300, q: 1.8 });
      bruit(s, { t, duree: 0.03, vol: 0.09, type: "highpass", f: 5200 });
      crepite(s, t, 0.05, 4, 3500, 0.06, {});
      ton(s, { f: 150, f1: 70, t, duree: 0.09, vol: 0.16, att: 0.002 });
    }
    voix(s, { f: 175, f1: 205, t: 0.42, duree: 0.5, vol: 0.12, formants: M_, vib: [6, 4] });
  },
  /** EN AVANT : un roulement de caisse claire et le clairon de la charge. */
  armee: (s) => {
    for (let i = 0; i < 7; i++) claire(s, i * 0.05, 0.05 + 0.012 * i);
    caisse(s, 0.36, 0.13, 60);
    [SOL4, DO5, MI5, SOL4 * 2].forEach((f, i) => cuivre(s, f, 0.1 + i * 0.12, i === 3 ? 0.5 : 0.14, 0.065));
  },
  /** TAGADA : ta-ga-da des trompettes, l'accord, la cymbale. */
  fanfare: (s) => {
    cuivre(s, RE5, 0, 0.11, 0.1);
    cuivre(s, RE5, 0.12, 0.11, 0.1);
    for (const f of [LA4, RE5, FAD5, LA5]) cuivre(s, f, 0.24, 0.55, 0.06);
    bruit(s, { t: 0.24, duree: 0.9, vol: 0.06, type: "highpass", f: 6500, q: 0.5, envoi: { salle: 0.5 } });
    caisse(s, 0.24, 0.14, 65);
  },
  /** CLANG : le marteau sur l'enclume, des étincelles. */
  forge: (s) => {
    ton(s, { f: 140, f1: 55, t: 0, duree: 0.12, vol: 0.22, att: 0.001 });
    bruit(s, { t: 0, duree: 0.04, vol: 0.18, type: "bandpass", f: 3200, q: 2 });
    cloche(s, 960, 0.002, 1.3, 0.12, [[1, 1], [2.76, 0.6], [5.4, 0.42], [8.93, 0.28], [13.34, 0.16]], { salle: 0.35 });
    crepite(s, 0.03, 0.45, 20, 6500, 0.05);
  },
  /** CLONG : une grosse pièce de fer, sourde et métallique, qui vibre. */
  fer: (s) => {
    ton(s, { f: 95, f1: 45, t: 0, duree: 0.18, vol: 0.2, att: 0.002 });
    fm(s, 290, 0, 1.2, 0.13, 1.41, 7, { salle: 0.45 });
    cloche(s, 290, 0, 1.0, 0.06, [[1, 1], [2.32, 0.5], [3.87, 0.35], [5.61, 0.2]]);
    bruit(s, { t: 0, duree: 0.05, vol: 0.12, type: "bandpass", f: 1900, q: 3 });
  },
  /** BONG : un gong de bronze qui gonfle et bat longtemps. */
  bronze: (s) => {
    cloche(s, 98, 0, 2.6, 0.16, [[1, 1], [1.006, 0.8], [1.47, 0.55], [2.09, 0.5], [2.56, 0.35], [3.18, 0.3], [4.03, 0.18]], { salle: 0.7 });
    bruit(s, { t: 0.05, duree: 1.6, vol: 0.05, type: "lowpass", f: 500, f1: 180, att: 0.4, envoi: { salle: 0.5 } });
    ton(s, { f: 60, f1: 45, t: 0, duree: 0.3, vol: 0.18, att: 0.002 });
  },
  /** PLOUF : le plongeon, l'éclaboussure, les bulles qui remontent. */
  mer: (s) => {
    ton(s, { f: 260, f1: 1050, glisse: 0.06, t: 0, duree: 0.14, vol: 0.26, att: 0.002 });
    bruit(s, { t: 0.01, duree: 0.45, vol: 0.26, type: "lowpass", f: 3800, f1: 260, q: 0.8, envoi: { salle: 0.4 } });
    for (let i = 0; i < 8; i++) {
      const f = hasard(500, 1200);
      ton(s, { f, f1: f * 1.9, t: 0.18 + i * hasard(0.05, 0.08), duree: 0.05, vol: 0.05, att: 0.002, envoi: { salle: 0.3 } });
    }
  },
  /** YOUPI : la langue de belle-mère, les confettis, le cri de joie. */
  fete: (s) => {
    for (const d of [0, 7]) ton(s, { type: "sawtooth", f: 330 + d, f1: 470 + d, glisse: 0.12, t: 0, duree: 0.5, vol: 0.05, att: 0.01, tenue: 0.3, vib: [9, 8], bas: [1200, 2600] });
    voix(s, { f: 380, f1: 560, t: 0.08, duree: 0.2, vol: 0.07, formants: OU });
    voix(s, { f: 560, f1: 620, t: 0.26, duree: 0.25, vol: 0.07, formants: I_ });
    crepite(s, 0.1, 0.7, 34, 5200, 0.045, { salle: 0.3 });
  },
  /** BLING : le tiroir-caisse, puis des pièces qui étincellent. */
  or: (s) => {
    bruit(s, { t: 0, duree: 0.025, vol: 0.16, type: "highpass", f: 4500 });
    fm(s, 1568, 0.01, 0.7, 0.08, 3.5, 2.2, { salle: 0.5, echo: 0.2 });
    [2093, 2637, 3136, 3951, 4186].forEach((f, i) => cloche(s, f, 0.06 + i * 0.055, 0.5, 0.035, [[1, 1], [2.4, 0.3]], { salle: 0.4, echo: 0.3 }));
    for (let i = 0; i < 6; i++) fm(s, hasard(2600, 4000), 0.25 + i * hasard(0.04, 0.07), 0.25, 0.025, 1.73, 1.5, { salle: 0.3 });
  },
  /** FLAP : des battements d'ailes et un oiseau qui pépie. */
  plumes: (s) => {
    for (let i = 0; i < 4; i++) bruit(s, { t: i * 0.09, duree: 0.08, vol: 0.19 - i * 0.02, type: "bandpass", f: 500, f1: 1300, q: 1, att: 0.015 });
    for (let i = 0; i < 3; i++) ton(s, { f: 2300 + i * 200, f1: 3600, t: 0.32 + i * 0.09, duree: 0.06, vol: 0.075, att: 0.003, vib: [40, 300], envoi: { salle: 0.3, echo: 0.2 } });
    bruit(s, { t: 0, duree: 0.45, vol: 0.03, type: "highpass", f: 2500, att: 0.1 });
  },
  /** ERREUR 404 : un arpège qui déraille, le bourdon d'erreur, la friture, un bip. */
  introuvable: (s) => {
    const pas = [880, 1320, 660, 1760, 440, 1480, 990, 1245];
    pas.forEach((f, i) => ton(s, { type: "square", f, t: i * 0.032, duree: 0.03, vol: 0.045, att: 0.001 }));
    const g = s.ac.createGain();
    g.gain.value = 0.22;
    const w = sature(s, 30);
    w.connect(g);
    brancher(s, g, { echo: 0.2 });
    for (const f of [220, 233]) ton(s, { type: "square", f, t: 0.28, duree: 0.36, vol: 0.05, att: 0.002, tenue: 0.25, vers: w });
    bruit(s, { t: 0.26, duree: 0.34, vol: 0.05, type: "highpass", f: 3000, hache: 22 });
    ton(s, { f: 1000, t: 0.68, duree: 0.09, vol: 0.06, att: 0.002, tenue: 0.05 });
  },
  /** MEUH : la vache, sa voix qui glisse, et sa cloche. */
  vache: (s) => {
    for (const [f, t] of [[540, 0], [800, 0]] as const) ton(s, { type: "square", f, t, duree: 0.45, vol: 0.035, att: 0.002, bas: [1400, 900] });
    voix(s, { f: 118, f1: 96, t: 0.05, duree: 0.95, vol: 0.28, formants: EU, vib: [5, 2.5], envoi: { salle: 0.3 } });
    voix(s, { f: 236, f1: 192, t: 0.05, duree: 0.95, vol: 0.08, formants: OU });
  },
  /** BOUM : le souffle de l'explosion, son grondement, les débris qui retombent. */
  atomique: (s) => {
    ton(s, { f: 72, f1: 24, t: 0, duree: 1.7, vol: 0.38, att: 0.003 });
    const w = sature(s, 12), g = s.ac.createGain();
    g.gain.value = 0.9;
    w.connect(g);
    brancher(s, g, { salle: 0.6 });
    bruit(s, { t: 0, duree: 1.9, vol: 0.34, type: "lowpass", f: 3200, f1: 70, q: 0.6, brun: true, vers: w });
    bruit(s, { t: 0, duree: 0.04, vol: 0.22, type: "highpass", f: 2000 });
    crepite(s, 0.25, 1.1, 26, 1600, 0.05, { salle: 0.4 });
  },
  /** WOUSH : l'allumage, la fusée qui monte en sifflant, le pop. */
  fusee: (s) => {
    bruit(s, { t: 0, duree: 0.72, vol: 0.15, type: "bandpass", f: 220, f1: 2600, q: 0.8, att: 0.25 });
    ton(s, { type: "sawtooth", f: 80, f1: 420, t: 0, duree: 0.72, vol: 0.05, att: 0.2, bas: [400, 1800] });
    ton(s, { f: 620, f1: 2500, t: 0.05, duree: 0.68, vol: 0.03, att: 0.2, envoi: { echo: 0.2 } });
    ton(s, { f: 320, f1: 80, t: 0.74, duree: 0.12, vol: 0.18, att: 0.001 });
    bruit(s, { t: 0.74, duree: 0.06, vol: 0.16, type: "highpass", f: 1500, envoi: { salle: 0.4 } });
    crepite(s, 0.76, 0.4, 14, 5000, 0.04, { salle: 0.4 });
  },
  /** BRRR : le givre qui tinte, le vent glacé, les dents qui claquent. */
  neige: (s) => {
    for (const f of [1760, 2349, 2637, 3520, 2093]) fm(s, f, hasard(0, 0.3), 0.6, 0.045, 2.71, 1.2, { salle: 0.6, echo: 0.3 });
    bruit(s, { t: 0, duree: 1.1, vol: 0.1, type: "bandpass", f: 700, f1: 1500, q: 3, att: 0.3, envoi: { salle: 0.4 } });
    for (let i = 0; i < 14; i++) bruit(s, { t: 0.15 + i * 0.028, duree: 0.012, vol: 0.1, type: "bandpass", f: 2600, q: 4 });
  },
  /** GRRR : la bête qui gronde, puis rugit. */
  sauvage: (s) => {
    const w = sature(s, 18), lfo = s.ac.createOscillator(), am = s.ac.createGain(), prof = s.ac.createGain();
    const t = s.ac.currentTime;
    am.gain.value = 0.18;
    prof.gain.value = 0.12;
    lfo.frequency.value = 27;
    lfo.connect(prof).connect(am.gain);
    lfo.start(t);
    lfo.stop(t + 1);
    w.connect(am);
    brancher(s, am, { salle: 0.3 });
    ton(s, { type: "sawtooth", f: 72, f1: 52, t: 0, duree: 0.85, vol: 0.16, att: 0.05, tenue: 0.4, bas: [700, 300], vers: w });
    ton(s, { type: "sawtooth", f: 108, f1: 80, t: 0, duree: 0.85, vol: 0.07, att: 0.05, tenue: 0.4, bas: [900, 400], vers: w });
    bruit(s, { t: 0.05, duree: 0.7, vol: 0.06, type: "bandpass", f: 900, q: 3, hache: 27 });
  },
};

/** Une carte sans famille, selon son emplacement (arme, tête, haut, pieds, bas). */
const EMPLACEMENTS: readonly ((s: Studio) => void)[] = [
  /** TCHAC : la lame qui fend l'air et tinte. */
  (s) => {
    bruit(s, { t: 0, duree: 0.16, vol: 0.13, type: "bandpass", f: 3500, f1: 800, q: 1.2, att: 0.03 });
    cloche(s, 2200, 0.1, 0.4, 0.05, [[1, 1], [2.6, 0.4]], { salle: 0.4 });
    ton(s, { f: 160, f1: 70, t: 0.1, duree: 0.08, vol: 0.12, att: 0.001 });
  },
  /** BOING : un ressort. */
  (s) => ton(s, { f: 180, f1: 260, t: 0, duree: 0.6, vol: 0.13, att: 0.003, vib: [14, 55], envoi: { salle: 0.2 } }),
  /** BONK : un bloc de bois. */
  (s) => {
    ton(s, { f: 540, f1: 420, t: 0, duree: 0.08, vol: 0.18, att: 0.001 });
    bruit(s, { t: 0, duree: 0.04, vol: 0.1, type: "bandpass", f: 1200, q: 4 });
    ton(s, { f: 540, f1: 420, t: 0.13, duree: 0.06, vol: 0.09, att: 0.001 });
  },
  /** HOP : le saut, puis la réception. */
  (s) => {
    ton(s, { f: 300, f1: 950, t: 0, duree: 0.13, vol: 0.1, att: 0.003 });
    ton(s, { f: 120, f1: 60, t: 0.24, duree: 0.1, vol: 0.14, att: 0.001 });
    bruit(s, { t: 0.24, duree: 0.05, vol: 0.06, type: "lowpass", f: 600 });
  },
  /** HOUPLA : un sifflet qui monte et redescend. */
  (s) => {
    ton(s, { f: 660, f1: 990, t: 0, duree: 0.16, vol: 0.07, att: 0.01, vib: [6, 10] });
    ton(s, { f: 990, f1: 740, t: 0.17, duree: 0.24, vol: 0.07, att: 0.01, vib: [6, 10], envoi: { salle: 0.3 } });
  },
];

/* ---------- Les recettes ---------- */

/** Toutes les recettes, par nom : chacune se joue dans un studio, avec ses réglages. */
export const RECETTES = {
  /** Une carte qui multiplie : le son de sa famille (ou de son emplacement), la note du maillon, l'éclat d'or si doublé. */
  carte: (s: Studio, famille: string | null, slot: number, double: boolean, rang: number): void => {
    (famille && FAMILLES[famille] ? FAMILLES[famille]! : EMPLACEMENTS[slot] ?? EMPLACEMENTS[0]!)(s);
    const f = ECHELLE[Math.min(Math.max(rang, 1) - 1, ECHELLE.length - 1)]!;
    fm(s, f, 0.05, 0.6, 0.06, 2, 1.4, { salle: 0.4, echo: 0.25 });
    ton(s, { type: "triangle", f: f / 2, t: 0.05, duree: 0.4, vol: 0.05, att: 0.004 });
    if (double) {
      [RE5, FAD5, LA5, RE6].forEach((n, i) => cloche(s, n, 0.12 + i * 0.05, 0.6, 0.04, [[1, 1], [2.01, 0.35], [3, 0.15]], { salle: 0.5, echo: 0.3 }));
      bruit(s, { t: 0.1, duree: 0.5, vol: 0.05, type: "highpass", f: 5000, att: 0.15, envoi: { salle: 0.5 } });
      ton(s, { f: 55, f1: 40, t: 0.12, duree: 0.4, vol: 0.14, att: 0.003 });
    }
  },
  /** Une carte qui compte : un coup de bois, plus haut à chaque carte. */
  compte: (s: Studio, rang: number): void => {
    const f = ECHELLE[Math.min(rang, ECHELLE.length - 1)]! / 2;
    ton(s, { f, f1: f * 0.8, t: 0, duree: 0.09, vol: 0.32, att: 0.001 });
    bruit(s, { t: 0, duree: 0.04, vol: 0.15, type: "bandpass", f: f * 4, q: 5 });
  },
  /** Une carte de la machine qui se retourne. */
  revele: (s: Studio): void => {
    bruit(s, { t: 0, duree: 0.07, vol: 0.2, type: "highpass", f: 3200, f1: 1400, q: 0.8, att: 0.01 });
    ton(s, { f: 110, f1: 70, t: 0.04, duree: 0.1, vol: 0.22, att: 0.001 });
  },
  /** La combinaison posée : chacune son motif. */
  combinaison: (s: Studio, lab: number): void => {
    if (lab === 0) {
      tom(s, 0, 0.22, 110);
      ton(s, { f: 520, f1: 420, t: 0.12, duree: 0.07, vol: 0.14, att: 0.001 });
    } else if (lab === 1 || lab === 2) {
      // L'assaut groupé : les tambours de guerre, un coup par carte du groupe.
      for (let i = 0; i <= lab; i++) caisse(s, i * 0.15, 0.2 + i * 0.03, 62);
      cuivre(s, RE3, 0.05, 0.4 + 0.15 * lab, 0.07);
      cuivre(s, LA3, 0.05, 0.4 + 0.15 * lab, 0.05);
    } else if (lab === 3) {
      // L'alliance : un arpège de harpe.
      [RE3, LA3, RE4, FAD4, LA4, RE5].forEach((f, i) => {
        ton(s, { type: "triangle", f, t: i * 0.05, duree: 0.9, vol: 0.06, att: 0.002, envoi: { salle: 0.6, echo: 0.2 } });
        ton(s, { f: f * 2, t: i * 0.05, duree: 0.4, vol: 0.02, att: 0.002 });
      });
    } else if (lab === 4) {
      // L'armée complète : la marche et le cor.
      for (const [t, v] of [[0, 0.15], [0.2, 0.11], [0.3, 0.11], [0.4, 0.15]] as const) caisse(s, t, v, 58);
      for (let i = 0; i < 4; i++) claire(s, 0.1 + i * 0.1, 0.045);
      for (const f of [RE3, LA3, RE4]) cuivre(s, f, 0.2, 0.7, 0.06);
    } else {
      // La bombe H : le souffle lointain, puis le chœur.
      ton(s, { f: 60, f1: 28, t: 0, duree: 1.3, vol: 0.3, att: 0.004 });
      bruit(s, { t: 0, duree: 1.4, vol: 0.2, type: "lowpass", f: 1800, f1: 80, brun: true, envoi: { salle: 0.6 } });
      for (const f of [RE3, FAD3, LA3]) voix(s, { f, t: 0.3, duree: 1.3, vol: 0.05, formants: A_, vib: [5, 1.5], envoi: { salle: 0.7 } });
    }
  },
  /** La farce des Drôles : un rire de kazoo et un ressort. */
  farce: (s: Studio): void => {
    for (let i = 0; i < 4; i++) voix(s, { f: 330 - i * 18, f1: 300 - i * 18, t: i * 0.11, duree: 0.09, vol: 0.14, formants: A_ });
    ton(s, { f: 200, f1: 300, t: 0.48, duree: 0.45, vol: 0.12, att: 0.003, vib: [13, 45] });
  },
  /** Le combo : un roulement de timbales, puis les cuivres ; au gros combo la cymbale et le chœur ; déchaîné, l'explosion et les étincelles. */
  combo: (s: Studio, niveau: number): void => {
    const n = 4 + 2 * niveau;
    for (let i = 0; i < n; i++) tom(s, i * 0.055, 0.06 + i * 0.015, 90 + (i % 2) * 8);
    const t = n * 0.055;
    caisse(s, t, 0.25, 55);
    const accord = niveau >= 3 ? [RE3, LA3, RE4, FAD4, LA4, RE5] : niveau === 2 ? [RE3, LA3, RE4, FAD4, LA4] : [RE4, FAD4, LA4];
    for (const f of accord) cuivre(s, f, t, 0.7 + 0.35 * niveau, 0.055);
    if (niveau >= 2) {
      bruit(s, { t, duree: 1.4, vol: 0.08, type: "highpass", f: 6000, q: 0.5, envoi: { salle: 0.6 } });
      for (const f of [RE4, FAD4, LA4]) voix(s, { f, t: t + 0.05, duree: 1.2, vol: 0.035, formants: A_, vib: [5, 2], envoi: { salle: 0.7 } });
    }
    if (niveau >= 3) {
      ton(s, { f: 70, f1: 25, t, duree: 1.5, vol: 0.2, att: 0.003 });
      bruit(s, { t, duree: 1.5, vol: 0.12, type: "lowpass", f: 2500, f1: 80, brun: true, envoi: { salle: 0.6 } });
      [RE5, FAD5, LA5, RE6, 1479.98, 1760].forEach((f, i) => cloche(s, f, t + 0.2 + i * 0.07, 0.6, 0.035, [[1, 1], [2.01, 0.3]], { salle: 0.5, echo: 0.3 }));
    }
  },
  /** Un piège : la cape qui file, la lame tirée, puis les pièces chez le voleur et l'accordéon des pirates (en montant pour toi, en descendant contre toi, avec le trombone triste). */
  piege: (s: Studio, tien: boolean): void => {
    bruit(s, { t: 0, duree: 0.26, vol: 0.1, type: "bandpass", f: 380, f1: 2100, q: 0.9, att: 0.06 });
    bruit(s, { t: 0.12, duree: 0.22, vol: 0.08, type: "highpass", f: 2500, f1: 6000 });
    cloche(s, 3100, 0.3, 0.5, 0.035, [[1, 1], [2.3, 0.4]], { salle: 0.4 });
    for (let i = 0; i < 7; i++) {
      const f = tien ? 2300 * Math.pow(1.09, i) : 3600 * Math.pow(0.92, i);
      fm(s, f * hasard(0.97, 1.03), 0.35 + i * 0.06, 0.22, 0.03, 1.73, 1.4, { salle: 0.3 });
    }
    const notes = tien ? [RE4, FAD4, LA4, RE5] : [LA4, FA4, RE4];
    notes.forEach((f, i) => {
      for (const d of [0, 1.006]) ton(s, { type: "square", f: f * (d || 1), t: 0.75 + i * 0.13, duree: 0.13, vol: 0.022, att: 0.01, vib: [7, 3], bas: [1800, 1100] });
    });
    if (!tien) ton(s, { type: "sawtooth", f: 233, f1: 155, glisse: 0.6, t: 1.15, duree: 0.7, vol: 0.06, att: 0.03, vib: [6, 4], bas: [700, 400], envoi: { salle: 0.3 } });
  },
  /** La machine montre son jeu. */
  machine: (s: Studio): void => {
    tom(s, 0, 0.18, 80);
    cuivre(s, RE3, 0.02, 0.45, 0.07);
    cuivre(s, FA3, 0.02, 0.45, 0.06);
  },
  /** Le coup qui porte : un impact, plus lourd quand il frappe fort, et un accord (majeur pour toi, mineur contre toi). */
  coup: (s: Studio, force: number, pourToi: boolean): void => {
    const v = Math.min(0.36, 0.18 + 0.004 * force);
    ton(s, { f: 130, f1: 38, t: 0, duree: 0.5 + force / 120, vol: v, att: 0.001 });
    bruit(s, { t: 0, duree: 0.3, vol: v * 0.7, type: "lowpass", f: 1800, f1: 120, brun: true, envoi: { salle: 0.4 } });
    bruit(s, { t: 0, duree: 0.03, vol: 0.14, type: "bandpass", f: 2600, q: 2 });
    for (const f of pourToi ? [RE4, FAD4, LA4] : [RE3, FA3, LA3]) cuivre(s, f, 0.06, 0.45, 0.05);
  },
  /** La mêlée : deux lames qui se heurtent, et la foule qui gronde. */
  melee: (s: Studio): void => {
    fm(s, 1850, 0, 0.5, 0.08, 2.41, 3, { salle: 0.4 });
    fm(s, 2250, 0.13, 0.5, 0.08, 2.41, 3, { salle: 0.4 });
    bruit(s, { t: 0, duree: 0.05, vol: 0.12, type: "highpass", f: 3000 });
    bruit(s, { t: 0.13, duree: 0.05, vol: 0.12, type: "highpass", f: 3000 });
    bruit(s, { t: 0.1, duree: 0.7, vol: 0.06, type: "bandpass", f: 400, q: 1.2, att: 0.15, brun: true, envoi: { salle: 0.5 } });
    caisse(s, 0.13, 0.15, 60);
  },
  /** Personne ne frappe : deux coups de bois. */
  egalite: (s: Studio): void => {
    ton(s, { f: 460, f1: 380, t: 0, duree: 0.09, vol: 0.2, att: 0.001 });
    ton(s, { f: 460, f1: 380, t: 0.16, duree: 0.09, vol: 0.16, att: 0.001 });
  },
  /** L'usure : un cœur lourd et une poutre qui grince. */
  usure: (s: Studio, n: number): void => {
    for (const t of [0, 0.18]) ton(s, { f: 64, f1: 42, t, duree: 0.25, vol: 0.2 + Math.min(0.1, n * 0.02), att: 0.004 });
    ton(s, { type: "sawtooth", f: 90, f1: 70, t: 0.3, duree: 0.6, vol: 0.03, att: 0.1, bas: [500, 300], vib: [11, 6] });
  },
  /** Le pillage : la bourse qui se remplit. */
  pillage: (s: Studio): void => {
    for (let i = 0; i < 9; i++) fm(s, hasard(2200, 3800), i * hasard(0.03, 0.06), 0.2, 0.06, 1.73, 1.4, { salle: 0.3 });
    bruit(s, { t: 0.25, duree: 0.12, vol: 0.12, type: "bandpass", f: 900, q: 1.5 });
  },
  /** Le front de la manche, à son ouverture. */
  front: (s: Studio, n: number): void => {
    if (n === 0) {
      // Calme : le vent doux, un oiseau.
      bruit(s, { t: 0, duree: 1.2, vol: 0.22, type: "bandpass", f: 500, f1: 900, q: 2, att: 0.4, envoi: { salle: 0.4 } });
      ton(s, { f: 2600, f1: 3400, t: 0.5, duree: 0.08, vol: 0.09, vib: [35, 250], envoi: { echo: 0.3 } });
    } else if (n === 1) {
      // Guerre totale : le cor de guerre et les tambours.
      cuivre(s, RE2, 0, 1.1, 0.1);
      cuivre(s, LA2, 0.05, 1.05, 0.06);
      for (const t of [0.1, 0.45, 0.8]) caisse(s, t, 0.2, 55);
    } else if (n === 2) {
      // Bombardement : un obus qui siffle en tombant, l'explosion au loin.
      ton(s, { f: 2200, f1: 500, t: 0, duree: 0.85, vol: 0.035, att: 0.05, envoi: { salle: 0.3 } });
      ton(s, { f: 60, f1: 25, t: 0.85, duree: 1.0, vol: 0.25, att: 0.003 });
      bruit(s, { t: 0.85, duree: 1.0, vol: 0.12, type: "lowpass", f: 900, f1: 60, brun: true, envoi: { salle: 0.7 } });
    } else if (n === 3) {
      // Assaut général : le clairon de la charge, vite, et les tambours.
      [SOL4, DO5, MI5, SOL4 * 2].forEach((f, i) => cuivre(s, f, i * 0.09, i === 3 ? 0.45 : 0.09, 0.06));
      for (let i = 0; i < 6; i++) claire(s, i * 0.07, 0.04 + i * 0.008);
    } else if (n === 4) {
      // Pillage : le coffre qui grince et les pièces.
      ton(s, { type: "sawtooth", f: 140, f1: 220, t: 0, duree: 0.5, vol: 0.06, att: 0.05, bas: [600, 900], vib: [18, 10] });
      for (let i = 0; i < 8; i++) fm(s, hasard(2200, 3800), 0.45 + i * hasard(0.03, 0.06), 0.2, 0.06, 1.73, 1.4);
    } else if (n === 5) {
      // Petite troupe : le fifre et une caisse claire.
      [RE5, MI5, FAD5, RE5].forEach((f, i) => ton(s, { f: f * 2, t: i * 0.11, duree: 0.12, vol: 0.07, att: 0.01, vib: [6, 8], envoi: { salle: 0.4 } }));
      claire(s, 0, 0.08);
      claire(s, 0.33, 0.08);
    } else {
      // Mobilisation : des pas qui arrivent, de plus en plus nombreux.
      for (let i = 0; i < 6; i++) {
        bruit(s, { t: i * 0.16, duree: 0.06, vol: 0.08 + i * 0.016, type: "lowpass", f: 500 });
        ton(s, { f: 90, f1: 60, t: i * 0.16, duree: 0.08, vol: 0.09 + i * 0.016, att: 0.002 });
      }
      crepite(s, 0, 0.9, 10, 3000, 0.02);
    }
  },
  /** La fin du duel : la fanfare de la victoire, le cor de la défaite, ou deux accords. */
  fin: (s: Studio, issue: number): void => {
    if (issue > 0) {
      for (let i = 0; i < 6; i++) tom(s, i * 0.07, 0.07 + i * 0.02, 100);
      [[RE4, 0.45], [FAD4, 0.57], [LA4, 0.69]].forEach(([f, t]) => cuivre(s, f!, t!, 0.11, 0.08));
      for (const f of [RE4, FAD4, LA4, RE5]) cuivre(s, f, 0.82, 1.6, 0.06);
      caisse(s, 0.82, 0.25, 55);
      bruit(s, { t: 0.82, duree: 1.6, vol: 0.08, type: "highpass", f: 6000, envoi: { salle: 0.6 } });
      [RE5, FAD5, LA5, RE6].forEach((f, i) => cloche(s, f, 1.1 + i * 0.09, 0.8, 0.035, [[1, 1], [2.01, 0.3]], { salle: 0.5, echo: 0.3 }));
    } else if (issue < 0) {
      for (const [f, t, d] of [[RE4, 0, 0.5], [DO5 / 2, 0.45, 0.5], [LA3, 0.9, 0.5], [FA3, 1.35, 1.4]] as const) cuivre(s, f, t, d, 0.07);
      tom(s, 1.35, 0.16, 70);
    } else {
      for (const f of [RE3, LA3, RE4]) cuivre(s, f, 0, 0.6, 0.05);
      for (const f of [RE3, LA3, MI4]) cuivre(s, f, 0.6, 0.9, 0.05);
    }
  },
  /** Les gestes de la main. */
  prise: (s: Studio): void => bruit(s, { t: 0, duree: 0.08, vol: 0.7, type: "bandpass", f: 3200, f1: 1600, q: 1, att: 0.01 }),
  retour: (s: Studio): void => bruit(s, { t: 0, duree: 0.08, vol: 0.6, type: "bandpass", f: 1600, f1: 3200, q: 1, att: 0.01 }),
  pose: (s: Studio): void => {
    bruit(s, { t: 0, duree: 0.07, vol: 0.3, type: "lowpass", f: 2200, f1: 600 });
    ton(s, { f: 140, f1: 80, t: 0, duree: 0.1, vol: 0.3, att: 0.001 });
  },
  jete: (s: Studio): void => {
    bruit(s, { t: 0, duree: 0.12, vol: 0.22, type: "bandpass", f: 2500, f1: 900, q: 0.8, att: 0.02 });
    bruit(s, { t: 0.1, duree: 0.1, vol: 0.18, type: "bandpass", f: 2000, f1: 700, q: 0.8, att: 0.02 });
  },
  clic: (s: Studio): void => ton(s, { f: 820, f1: 640, t: 0, duree: 0.06, vol: 0.2, att: 0.001 }),
} as const;

type Recettes = typeof RECETTES;
type Arguments<K extends keyof Recettes> = Recettes[K] extends (s: Studio, ...a: infer P) => void ? P : never;

/** Joue une recette dans un contexte audio quelconque (le jeu, ou un `OfflineAudioContext` pour l'écouter en fichier). */
export function rendre<K extends keyof Recettes>(ac: BaseAudioContext, nom: K, ...a: Arguments<K>): void {
  (RECETTES[nom] as unknown as (s: Studio, ...x: Arguments<K>) => void)(monterLeStudio(ac), ...a);
}

/** Les sons du jeu : chacun ne part que si le son est voulu et que la page a reçu un geste. */
export const SONS = Object.fromEntries(
  (Object.keys(RECETTES) as (keyof Recettes)[]).map((nom) => [
    nom,
    (...a: unknown[]): void => {
      const s = enDirect();
      if (!s) return;
      try {
        (RECETTES[nom] as (s: Studio, ...x: unknown[]) => void)(s, ...a);
      } catch {
        // Un son qui échoue ne gêne jamais la partie.
      }
    },
  ]),
) as { [K in keyof Recettes]: (...a: Arguments<K>) => void };
