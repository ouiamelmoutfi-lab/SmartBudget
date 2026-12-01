import type { SQLiteDatabase } from 'expo-sqlite';
import { DATABASE_SCHEMA_SQL, INITIAL_CATEGORIES } from './schema.ts';

export type AppDatabase = SQLiteDatabase;

// Garde une file simple par base de données pour exécuter les requêtes une par une
// (évite qu'une lecture ne se lance pendant une restauration JSON).
let lastOperation: Promise<void> = Promise.resolve();

export function runSerialized<T>(_db: AppDatabase, task: () => Promise<T>): Promise<T> {
  const nextOperation = lastOperation.then(task);
  lastOperation = nextOperation.then(
    () => {},
    () => {},
  );
  return nextOperation;
}

// Exécute un groupe de requêtes dans une transaction SQLite atomique (tout ou rien).
export function runInTransaction<T>(
  db: AppDatabase,
  task: (tx: AppDatabase) => Promise<T>,
): Promise<T> {
  return runSerialized(db, async () => {
    await db.execAsync('BEGIN IMMEDIATE');
    try {
      const result = await task(db);
      await db.execAsync('COMMIT');
      return result;
    } catch (error) {
      await db.execAsync('ROLLBACK');
      throw error;
    }
  });
}

// Crée les tables, les 15 catégories initiales et les préférences au premier lancement.
export async function initializeDatabase(db: AppDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (versionRow?.user_version === 1) {
    return;
  }
  if (versionRow?.user_version !== 0) {
    throw new Error('Version de base de données incompatible.');
  }

  await runInTransaction(db, async (tx) => {
    const current = await tx.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    if (current?.user_version === 1) {
      return;
    }

    await tx.execAsync(DATABASE_SCHEMA_SQL);

    for (const type of ['EXPENSE', 'INCOME'] as const) {
      for (const [name, color, icon] of INITIAL_CATEGORIES[type]) {
        await tx.runAsync(
          'INSERT INTO categories (name, type, color, icon) VALUES (?, ?, ?, ?)',
          name,
          type,
          color,
          icon,
        );
      }
    }

    await tx.execAsync("INSERT INTO preferences VALUES (1, 'light', 'MAD'); PRAGMA user_version = 1;");
  });
}
