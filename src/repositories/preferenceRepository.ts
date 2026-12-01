import { runInTransaction, runSerialized, type AppDatabase } from '../database/database.ts';
import type { Preferences } from '../models/types.ts';

export function getPreferences(db: AppDatabase): Promise<Preferences> {
  return runSerialized(db, async () => {
    const row = await db.getFirstAsync<Preferences>(
      'SELECT theme, currency FROM preferences WHERE id = 1',
    );
    if (!row) {
      throw new Error('Paramètres introuvables.');
    }
    return row;
  });
}

export function updatePreferences(db: AppDatabase, prefs: Preferences): Promise<void> {
  return runInTransaction(db, async (tx) => {
    await tx.runAsync(
      'UPDATE preferences SET theme = ?, currency = ? WHERE id = 1',
      prefs.theme,
      prefs.currency,
    );
  });
}
