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
exports.GameRecord = exports.DIFFICULTIES = exports.GAME_MODES = void 0;
const mongoose_1 = __importStar(require("mongoose"));
exports.GAME_MODES = ['local', 'cpu', 'online', 'quickmatch', 'ranked'];
exports.DIFFICULTIES = ['easy', 'medium', 'hard', 'insane'];
const gameRecordSchema = new mongoose_1.Schema({
    mode: { type: String, enum: exports.GAME_MODES, required: true },
    winner: { type: String, enum: ['X', 'O', 'none'], required: true },
    moves: { type: [Number], default: [] },
    durationSeconds: { type: Number, required: true },
    abandoned: { type: Boolean, default: false },
    difficulty: { type: String, enum: exports.DIFFICULTIES },
    humanWon: { type: Boolean },
    vsBot: { type: Boolean },
}, { timestamps: true });
// Admin: recent games and time-window counts.
gameRecordSchema.index({ createdAt: -1 });
exports.GameRecord = mongoose_1.default.model('GameRecord', gameRecordSchema);
//# sourceMappingURL=GameRecord.js.map