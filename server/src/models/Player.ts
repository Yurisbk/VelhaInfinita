import mongoose, { Schema, Document } from 'mongoose';

export interface IPlayer extends Document {
  playerId: string;
  name: string;
  elo: number;
  rankedWins: number;
  rankedLosses: number;
  createdAt: Date;
  updatedAt: Date;
}

const PlayerSchema = new Schema<IPlayer>(
  {
    playerId: { type: String, required: true, unique: true, index: true },
    name:     { type: String, default: 'Jogador' },
    elo:      { type: Number, default: 1000 },
    rankedWins:   { type: Number, default: 0 },
    rankedLosses: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// Leaderboard/rank: sort by elo; the compound index also serves the tie-break.
PlayerSchema.index({ elo: -1, rankedWins: -1 });

/** "Played at least one ranked game", written without $expr so it can use indexes. */
// shortcut: the leaderboard walks the elo index and skips unranked players (all at 1000) on the way; cheap while
// almost every Player is ranked (they are created by ranked games). Add a partial index if unranked players pile up.
export const PLAYED_RANKED = { $or: [{ rankedWins: { $gt: 0 } }, { rankedLosses: { $gt: 0 } }] };

/** Ranked games a new player plays (against people or, with nobody online, the CPU) before entering the ranking. */
export const PLACEMENT_GAMES = 5;

/**
 * Finished the placement games: only these players are in the leaderboard and have a position.
 * $expr cannot use an index, but the leaderboard and the position still walk the elo index and only filter with it.
 */
export const PLACED = { $expr: { $gte: [{ $add: ['$rankedWins', '$rankedLosses'] }, PLACEMENT_GAMES] } };

export const Player = mongoose.model<IPlayer>('Player', PlayerSchema);
