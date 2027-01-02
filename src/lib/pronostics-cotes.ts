/**
 * Les cotes des paris de la semaine. Dès la semaine du 4 janvier 2027 (demande du pilote du 2 janvier), le jeu paie chaque
 * mise seule, sur son propre écart au résultat (`settle_predictions`, migrations 20270102000100 et 20270102001100) : il crée des statères pour qui
 * vise juste et en retire à qui est loin. La mise reste bornée par le serveur (`PREDICTION_STAKE_MAX`).
 */
export const COTES = [
  { ecart: 0, fois: 10, mot: "Pile" },
  { ecart: 3, fois: 5, mot: "À 3 près" },
  { ecart: 5, fois: 3, mot: "À 5 près" },
  { ecart: 10, fois: 1.5, mot: "À 10 près" },
  { ecart: Infinity, fois: 0.6, mot: "Plus loin" },
] as const;

/** La première semaine payée par le jeu, la même que `internal.prediction_jeu_paie_depuis`. */
export const JEU_PAIE_DEPUIS = "2027-01-04";
export const jeuPaie = (semaine: string): boolean => semaine >= JEU_PAIE_DEPUIS;

/** Ce que le jeu verse pour cette mise, à cette cote : compté en dixièmes, arrondi au statère du dessous, comme au serveur. */
export const gainALaCote = (mise: number, fois: number): number => Math.floor((mise * Math.round(fois * 10)) / 10);

/** Ce que reçoit une mise selon son écart au résultat : `internal.prediction_gain`. */
export const gainDuPari = (mise: number, ecart: number): number => gainALaCote(mise, COTES.find((c) => ecart <= c.ecart)!.fois);
