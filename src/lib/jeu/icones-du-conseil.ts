/** Les petites icônes des suggestions (29 décembre 2026) : 13 cases, en couleur, cernées ; dessinées pour ce site. */
import { grille, type Planche } from "./planche";

const PAL = { k: "#0a0e24", w: "#fff9e6", W: "#c9b98d", b: "#7fc4ff", B: "#2f6bff", y: "#ffe27a", o: "#ffb42e", O: "#b9780c", g: "#7df0a0", G: "#1f9d54", r: "#ff7a88", R: "#d8263c", s: "#dfe8fa", S: "#7d8bb4" } as const;
const DESSINS = {
  // La loupe : on étudie.
  open: ["...kkkkk.....", "..kSsssSk....", ".kSbbwbbSk...", ".ksbwbbbsk...", ".ksbbbbbsk...", ".ksbbbbbsk...", ".kSbbbbbSk...", "..kSsssSkk...", "...kkkkkook..", "........kook.", ".........kook", "..........kOk", "...........k."],
  // L'étoile : retenue.
  kept: ["......k......", ".....kyk.....", ".....kyk.....", "....kyyyk....", "kkkkkyyykkkkk", "kyyyyyyyooook", ".kyyyyyooook.", "..kyyyoooOk..", "...kyyooOk...", "..kyyoooOOk..", "..kyook.kOOk.", ".kookk...kkOk", ".kkk.......kk"],
  // La coche : faite.
  done: [".............", "...........k.", "..........kgk", ".........kggk", "........kggGk", ".k.....kggGk.", "kgk...kggGk..", "kggk.kggGk...", "kGggkggGk....", ".kGgggGk.....", "..kGgGk......", "...kGk.......", "....k........"],
  // La croix : écartée.
  declined: [".............", ".kk.......kk.", "krrk.....krRk", "krrrk...krRRk", ".krrrk.krRRk.", "..krrrkrRRk..", "...krrrRRk...", "...krrrRRk...", "..krrrkRRRk..", ".krrrk.kRRRk.", "krrrk...kRRRk", "kRRk.....kRRk", ".kk.......kk."],
  // Le marteau et la clé deviennent un engrenage : gérer.
  gerer: [".....kkk.....", "..kk.kyk.kk..", ".kyokkykkyok.", ".kooyyyyoook.", "..kyyooooOk..", "kkkyokkkoOkkk", "kyyyk...kooOk", "kkkyokkkoOkkk", "..kyoooooOk..", ".kyooooooOOk.", ".kookkokkOOk.", "..kk.kOk.kk..", ".....kkk....."],
  // La bulle : un message.
  message: [".............", ".kkkkkkkkkkk.", "kwwwwwwwwwwwk", "kwBBBBBBBBBwk", "kwwwwwwwwwwwk", "kwBBBBBBBwwwk", "kwwwwwwwwwwwk", "kwBBBBBwwwwWk", "kWWwwWWWWWWWk", ".kkkwWkkkkkk.", "...kwk.......", "...kk........", "............."],
  // La corbeille : retirer pour de bon.
  retirer: [".....kkk.....", "..kkkrrrkkk..", ".krrrrrrRRRk.", ".kkkkkkkkkkk.", "..krRrRrRRk..", "..krRrRrRRk..", "..krRrRrRRk..", "..krRrRrRRk..", "..krRrRrRRk..", "..krRrRrRRk..", "..krrrrRRRk..", "...kkkkkkk...", "............."],
  // Le cœur : les plus soutenues.
  coeur: [".............", "..kkk...kkk..", ".krrrk.krRRk.", "krwwrrkrrRRRk", "krwrrrrrrRRRk", "krrrrrrrrRRRk", ".krrrrrrRRRk.", "..krrrrRRRk..", "...krrRRRk...", "....krRRk....", ".....kRk.....", "......k......", "............."],
  // Le cadran : les plus récentes.
  recent: ["....kkkkk....", "..kkyyyyykk..", ".kyywwwwwook.", ".kywwwkwwwok.", "kywwwwkwwwwok", "kywwwwkwwwwok", "kywwwwkkkkwok", "kywwwwwwwwwok", "kywwwwwwwwwok", ".kowwwwwwwOk.", ".kookwwwkOOk.", "..kkoooOOkk..", "....kkkkk...."],
} as const;

export type IconeDuConseil = keyof typeof DESSINS;
export const iconeDuConseil = (nom: IconeDuConseil): Planche => grille(DESSINS[nom], PAL);
