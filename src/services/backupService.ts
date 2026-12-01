import { runInTransaction, type AppDatabase } from '../database/database.ts';
import { parseIsoDate } from '../utils/periods.ts';

const BACKUP_TABLES = {
  categories: ['id', 'name', 'type', 'color', 'icon'],
  recurrences: [
    'id',
    'title',
    'amount',
    'type',
    'category_id',
    'date',
    'payment_method',
    'description',
    'frequency',
    'next_date',
  ],
  transactions: [
    'id',
    'title',
    'amount',
    'type',
    'category_id',
    'date',
    'payment_method',
    'description',
    'created_at',
    'recurrence_id',
    'occurrence_date',
  ],
  budgets: ['id', 'category_id', 'amount', 'month', 'year'],
  preferences: ['id', 'theme', 'currency'],
} as const;

type BackupTableName = keyof typeof BACKUP_TABLES;
type BackupCellValue = string | number | null;
type BackupRow = Record<string, BackupCellValue>;

const TABLE_ORDER = Object.keys(BACKUP_TABLES) as BackupTableName[];

const POSITIVE_INTEGER_COLUMNS = new Set([
  'id',
  'category_id',
  'amount',
  'month',
  'year',
  'recurrence_id',
]);

const NULLABLE_COLUMNS = new Set([
  'category_id',
  'recurrence_id',
  'occurrence_date',
  'description',
  'payment_method',
]);

const DATE_COLUMNS = new Set(['date', 'next_date', 'occurrence_date']);

function createInvalidBackupError(): Error {
  return new Error(
    'Sauvegarde invalide ou incompatible. Les données locales sont conservées.',
  );
}

export function exportBackupJson(db: AppDatabase): Promise<string> {
  return runInTransaction(db, async (tx) => {
    const data: Partial<Record<BackupTableName, BackupRow[]>> = {};

    for (const table of TABLE_ORDER) {
      const columns = BACKUP_TABLES[table].join(', ');
      data[table] = await tx.getAllAsync<BackupRow>(
        `SELECT ${columns} FROM ${table} ORDER BY id`,
      );
    }

    return JSON.stringify(
      {
        format: 'smartbudget-amie',
        version: 1,
        data,
      },
      null,
      2,
    );
  });
}

function parseBackupJson(rawJson: string): Record<BackupTableName, BackupRow[]> {
  let document: {
    format?: unknown;
    version?: unknown;
    data?: Record<string, unknown>;
  };

  try {
    document = JSON.parse(rawJson);
  } catch {
    throw createInvalidBackupError();
  }

  if (
    !document ||
    document.format !== 'smartbudget-amie' ||
    document.version !== 1 ||
    !document.data
  ) {
    throw createInvalidBackupError();
  }

  for (const table of TABLE_ORDER) {
    const rows = document.data[table];
    if (!Array.isArray(rows) || (table === 'preferences' && rows.length !== 1)) {
      throw createInvalidBackupError();
    }

    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw createInvalidBackupError();
      }

      const record = row as BackupRow;

      for (const column of BACKUP_TABLES[table]) {
        const value = record[column];

        if (value === null && NULLABLE_COLUMNS.has(column)) {
          continue;
        }

        if (POSITIVE_INTEGER_COLUMNS.has(column)) {
          if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
            throw createInvalidBackupError();
          }
        } else if (typeof value !== 'string') {
          throw createInvalidBackupError();
        }

        if (DATE_COLUMNS.has(column) && typeof value === 'string') {
          parseIsoDate(value);
        }

        if (
          column === 'created_at' &&
          typeof value === 'string' &&
          !Number.isFinite(Date.parse(value))
        ) {
          throw createInvalidBackupError();
        }
      }

      if (record.type === 'EXPENSE' && 'payment_method' in record && !record.payment_method) {
        throw createInvalidBackupError();
      }

      if (record.recurrence_id != null && record.occurrence_date == null) {
        throw createInvalidBackupError();
      }
    }
  }

  return document.data as Record<BackupTableName, BackupRow[]>;
}

export function restoreBackupJson(db: AppDatabase, rawJson: string): Promise<void> {
  const parsedData = parseBackupJson(rawJson);

  return runInTransaction(db, async (tx) => {
    try {
      for (const table of [...TABLE_ORDER].reverse()) {
        await tx.execAsync(`DELETE FROM ${table}`);
      }

      for (const table of TABLE_ORDER) {
        const columns = BACKUP_TABLES[table];
        const placeholders = columns.map(() => '?').join(', ');
        const insertSql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;

        for (const row of parsedData[table]) {
          await tx.runAsync(
            insertSql,
            columns.map((column) => row[column]),
          );
        }
      }

      const invalidBudgetCategory = await tx.getFirstAsync(
        `SELECT 1
         FROM budgets b
         JOIN categories c ON c.id = b.category_id
         WHERE c.type <> 'EXPENSE'
         LIMIT 1`,
      );
      if (invalidBudgetCategory) {
        throw createInvalidBackupError();
      }
    } catch {
      throw createInvalidBackupError();
    }
  });
}
