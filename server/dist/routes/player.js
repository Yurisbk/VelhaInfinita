"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const Player_1 = require("../models/Player");
const gameSocket_1 = require("../sockets/gameSocket");
const router = (0, express_1.Router)();
/**
 * GET /api/player/leaderboard
 * Top players by ELO (only players who finished the placement games).
 * Declared before /:id so "leaderboard" is not treated as an id.
 */
router.get('/leaderboard', async (_req, res) => {
    try {
        const players = await Player_1.Player.find(Player_1.PLACED)
            .sort({ elo: -1, rankedWins: -1 })
            .limit(10)
            .select('-_id name elo rankedWins rankedLosses')
            .lean();
        res.json(players);
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Erro ao buscar ranking.' });
    }
});
/**
 * GET /api/player/:id
 * Returns public player stats (elo, name, wins, losses). In placement there is no rank yet, only `placement`.
 * 204 for a valid id with no profile: never played ranked, or deleted (indistinguishable on purpose).
 */
router.get('/:id', async (req, res) => {
    const { id } = req.params;
    if (!gameSocket_1.PLAYER_ID_RE.test(id)) {
        res.status(400).json({ message: 'ID inválido.' });
        return;
    }
    try {
        const player = await Player_1.Player.findOne({ playerId: id }).select('-_id playerId name elo rankedWins rankedLosses').lean();
        if (!player) {
            res.status(204).end();
            return;
        }
        const played = player.rankedWins + player.rankedLosses;
        if (played < Player_1.PLACEMENT_GAMES) {
            res.json({ ...player, placement: { played, total: Player_1.PLACEMENT_GAMES } });
            return;
        }
        const rank = (await Player_1.Player.countDocuments({ elo: { $gt: player.elo }, ...Player_1.PLACED })) + 1;
        res.json({ ...player, rank });
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Erro ao buscar jogador.' });
    }
});
/**
 * DELETE /api/player/:id
 * Deletes the player's data (nickname, ELO, W/L). Always 204 for a valid id,
 * whether it existed or not, so the route never reveals which ids exist.
 * A ranked match or queue still holding the id is cut loose first, so it never recreates the player.
 */
router.delete('/:id', async (req, res) => {
    const { id } = req.params;
    if (!gameSocket_1.PLAYER_ID_RE.test(id)) {
        res.status(400).json({ message: 'ID inválido.' });
        return;
    }
    try {
        await (0, gameSocket_1.forgetPlayerInMatches)(id);
        await Player_1.Player.deleteOne({ playerId: id });
        res.status(204).end();
    }
    catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Erro ao excluir dados do jogador.' });
    }
});
exports.default = router;
//# sourceMappingURL=player.js.map