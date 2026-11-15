"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.migrateRemoveNames = migrateRemoveNames;
/**
 * One-off, manual migration (never runs on start):
 *  - removes `players` (names) from every GameRecord;
 *  - sanitizes existing Player.name with the same rule used for new names.
 * Idempotent: a second run changes nothing.
 *
 * Usage (back up the database first):
 *   MONGO_URI="mongodb://..." npm run migrate:remove-names
 */
const mongoose_1 = __importDefault(require("mongoose"));
const GameRecord_1 = require("../models/GameRecord");
const Player_1 = require("../models/Player");
const sanitizeName_1 = require("../utils/sanitizeName");
async function migrateRemoveNames() {
    const withNames = { players: { $exists: true } };
    // Native collection: `players` is no longer in the schema, so Mongoose would strip the $unset.
    const gameRecordsWithNames = await GameRecord_1.GameRecord.collection.countDocuments(withNames);
    const fixes = [];
    for await (const p of Player_1.Player.find().select('name').lean().cursor()) {
        const clean = (0, sanitizeName_1.sanitizeName)(p.name, 'Jogador');
        if (clean !== p.name)
            fixes.push({ updateOne: { filter: { _id: p._id }, update: { $set: { name: clean } } } });
    }
    const unset = await GameRecord_1.GameRecord.collection.updateMany(withNames, { $unset: { players: '' } });
    const renamed = fixes.length ? await Player_1.Player.bulkWrite(fixes) : null;
    return {
        gameRecordsWithNames,
        playersToSanitize: fixes.length,
        gameRecordsUpdated: unset.modifiedCount,
        playersUpdated: renamed?.modifiedCount ?? 0,
    };
}
async function main() {
    const uri = process.env.MONGO_URI;
    if (!uri) {
        console.error('Defina MONGO_URI explicitamente (o .env não é lido por este script).');
        process.exit(1);
    }
    await mongoose_1.default.connect(uri);
    console.log(`Banco: ${mongoose_1.default.connection.host}/${mongoose_1.default.connection.name}`);
    const result = await migrateRemoveNames();
    console.log(`Antes: ${result.gameRecordsWithNames} GameRecord com nomes; ${result.playersToSanitize} Player com nome a sanitizar.`);
    console.log(`Alterados: ${result.gameRecordsUpdated} GameRecord; ${result.playersUpdated} Player.`);
    console.log(`Depois: ${await GameRecord_1.GameRecord.collection.countDocuments({ players: { $exists: true } })} GameRecord com nomes.`);
    await mongoose_1.default.disconnect();
}
if (require.main === module) {
    main().catch(async (err) => {
        console.error(err);
        await mongoose_1.default.disconnect().catch(() => { });
        process.exit(1);
    });
}
//# sourceMappingURL=migrate-remove-names.js.map