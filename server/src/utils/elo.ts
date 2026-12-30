export const K = 32;
/** Placement games move the ELO twice as fast, so 5 games are enough to find a player's level. */
export const PLACEMENT_K = 64;

/** New ratings after one game. Each side has its own K: a player in placement uses PLACEMENT_K, a bot uses 0. */
export function calcElo(
  winnerElo: number,
  loserElo: number,
  kWinner = K,
  kLoser = K,
): { winner: number; loser: number } {
  const expected = 1 / (1 + 10 ** ((loserElo - winnerElo) / 400));
  return {
    winner: Math.round(winnerElo + kWinner * (1 - expected)),
    loser:  Math.round(loserElo  - kLoser  * (1 - expected)),
  };
}
