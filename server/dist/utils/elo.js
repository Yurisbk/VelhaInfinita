"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calcElo = calcElo;
const K = 32;
function calcElo(winnerElo, loserElo) {
    const expected = 1 / (1 + 10 ** ((loserElo - winnerElo) / 400));
    return {
        winner: Math.round(winnerElo + K * (1 - expected)),
        loser: Math.round(loserElo + K * (0 - (1 - expected))),
    };
}
//# sourceMappingURL=elo.js.map