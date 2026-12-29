/**
 * One-off, manual migration (never runs on start):
 *  - removes `players` (names) from every GameRecord;
 *  - sanitizes existing Player.name with the same rule used for new names.
 * Idempotent: a second run changes nothing.
 *
 * Usage (back up the database first):
 *   MONGO_URI="mongodb://..." npm run migrate:remove-names
 */
import mongoose from 'mongoose';
import { GameRecord } from '../models/GameRecord';
import { Player } from '../models/Player';
import { sanitizeName } from '../utils/sanitizeName';

export interface MigrationResult {
  gameRecordsWithNames: number;
  playersToSanitize: number;
  gameRecordsUpdated: number;
  playersUpdated: number;
}

export async function migrateRemoveNames(): Promise<MigrationResult> {
  const withNames = { players: { $exists: true } };
  // Native collection: `players` is no longer in the schema, so Mongoose would strip the $unset.
  const gameRecordsWithNames = await GameRecord.collection.countDocuments(withNames);

  const fixes: { updateOne: { filter: { _id: unknown }; update: { $set: { name: string } } } }[] = [];
  for await (const p of Player.find().select('name').lean().cursor()) {
    const clean = sanitizeName(p.name, 'Jogador');
    if (clean !== p.name) fixes.push({ updateOne: { filter: { _id: p._id }, update: { $set: { name: clean } } } });
  }

  const unset = await GameRecord.collection.updateMany(withNames, { $unset: { players: '' } });
  const renamed = fixes.length ? await Player.bulkWrite(fixes) : null;

  return {
    gameRecordsWithNames,
    playersToSanitize: fixes.length,
    gameRecordsUpdated: unset.modifiedCount,
    playersUpdated: renamed?.modifiedCount ?? 0,
  };
}

async function main(): Promise<void> {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('Defina MONGO_URI explicitamente (o .env não é lido por este script).');
    process.exit(1);
  }
  await mongoose.connect(uri);
  console.log(`Banco: ${mongoose.connection.host}/${mongoose.connection.name}`);
  const result = await migrateRemoveNames();
  console.log(`Antes: ${result.gameRecordsWithNames} GameRecord com nomes; ${result.playersToSanitize} Player com nome a sanitizar.`);
  console.log(`Alterados: ${result.gameRecordsUpdated} GameRecord; ${result.playersUpdated} Player.`);
  console.log(`Depois: ${await GameRecord.collection.countDocuments({ players: { $exists: true } })} GameRecord com nomes.`);
  await mongoose.disconnect();
}

if (require.main === module) {
  main().catch(async (err) => {
    console.error(err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
