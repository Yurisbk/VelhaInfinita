"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.Player = exports.PLACED = exports.PLACEMENT_GAMES = exports.PLAYED_RANKED = void 0;
const mongoose_1 = __importStar(require("mongoose"));
const PlayerSchema = new mongoose_1.Schema({
    playerId: { type: String, required: true, unique: true, index: true },
    name: { type: String, default: 'Jogador' },
    elo: { type: Number, default: 1000 },
    rankedWins: { type: Number, default: 0 },
    rankedLosses: { type: Number, default: 0 },
}, { timestamps: true });
// Leaderboard/rank: sort by elo; the compound index also serves the tie-break.
PlayerSchema.index({ elo: -1, rankedWins: -1 });
/** "Played at least one ranked game", written without $expr so it can use indexes. */
// shortcut: the leaderboard walks the elo index and skips unranked players (all at 1000) on the way; cheap while
// almost every Player is ranked (they are created by ranked games). Add a partial index if unranked players pile up.
exports.PLAYED_RANKED = { $or: [{ rankedWins: { $gt: 0 } }, { rankedLosses: { $gt: 0 } }] };
/** Ranked games a new player plays (against people or, with nobody online, the CPU) before entering the ranking. */
exports.PLACEMENT_GAMES = 5;
/**
 * Finished the placement games: only these players are in the leaderboard and have a position.
 * $expr cannot use an index, but the leaderboard and the position still walk the elo index and only filter with it.
 */
exports.PLACED = { $expr: { $gte: [{ $add: ['$rankedWins', '$rankedLosses'] }, exports.PLACEMENT_GAMES] } };
exports.Player = mongoose_1.default.model('Player', PlayerSchema);
//# sourceMappingURL=Player.js.map