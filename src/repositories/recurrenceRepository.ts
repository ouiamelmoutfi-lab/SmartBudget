import { runInTransaction, runSerialized, type AppDatabase } from '../database/database.ts';
import type { BudgetAlert, EntryInput, Recurrence, RecurrenceFrequency } from '../models/types.ts';
import { getNextDueDate, getTodayIso, parseIsoDate } from '../utils/periods.ts';
import {
  ENTRY_COLUMNS_LIST,
  validateEntryInput,
  writeEntryInTransaction,
} from './transactionRepository.ts';

export function listRecurrences(db: AppDatabase): Promise<Recurrence[]> {
  const query = `
    SELECT r.*, c.name AS category
    FROM recurrences r
    JOIN categories c ON c.id = r.category_id
    ORDER BY r.next_date, r.id
  `;
  return runSerialized(db, () => db.getAllAsync<Recurrence>(query));
}

export function saveRecurrence(
  db: AppDatabase,
  entry: EntryInput,
  frequency: RecurrenceFrequency,
  id?: number,
): Promise<void> {
  return runInTransaction(db, async (tx) => {
    const values = validateEntryInput(entry);

    if (id == null) {
      await tx.runAsync(
        `INSERT INTO recurrences (${ENTRY_COLUMNS_LIST}, frequency, next_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ...values,
        frequency,
        entry.date,
      );
      return;
    }

    const existing = await tx.getFirstAsync<Recurrence>(
      'SELECT * FROM recurrences WHERE id = ?',
      id,
    );
    if (!existing) {
      throw new Error('Récurrence introuvable.');
    }

    let nextDate = existing.next_date;
    if (entry.date !== existing.date || frequency !== existing.frequency) {
      const lastOccurrence = await tx.getFirstAsync<{ date: string | null }>(
        'SELECT MAX(occurrence_date) AS date FROM transactions WHERE recurrence_id = ?',
        id,
      );
      nextDate = entry.date;
      while (lastOccurrence?.date && nextDate <= lastOccurrence.date) {
        nextDate = getNextDueDate(nextDate, frequency, entry.date);
      }
    }

    await tx.runAsync(
      `UPDATE recurrences
       SET title = ?, amount = ?, type = ?, category_id = ?, date = ?,
           payment_method = ?, description = ?, frequency = ?, next_date = ?
       WHERE id = ?`,
      ...values,
      frequency,
      nextDate,
      id,
    );
  });
}

export function deleteRecurrence(db: AppDatabase, id: number): Promise<void> {
  return runInTransaction(db, async (tx) => {
    const result = await tx.runAsync('DELETE FROM recurrences WHERE id = ?', id);
    if (result.changes !== 1) {
      throw new Error('Élément introuvable.');
    }
  });
}

// Parcourt les règles arrivées à échéance et crée chaque occurrence manquante de façon idempotente.
export function processDueRecurrences(
  db: AppDatabase,
  asOfDate: string = getTodayIso(),
): Promise<BudgetAlert[]> {
  parseIsoDate(asOfDate);

  return runInTransaction(db, async (tx) => {
    const dueRules = await tx.getAllAsync<Recurrence>(
      'SELECT * FROM recurrences WHERE next_date <= ? ORDER BY next_date, id',
      asOfDate,
    );

    const triggeredAlerts: BudgetAlert[] = [];

    for (const rule of dueRules) {
      let currentDue = rule.next_date;

      while (currentDue <= asOfDate) {
        const alreadyRecorded = await tx.getFirstAsync(
          'SELECT id FROM transactions WHERE recurrence_id = ? AND occurrence_date = ?',
          rule.id,
          currentDue,
        );

        if (!alreadyRecorded) {
          const alerts = await writeEntryInTransaction(
            tx,
            { ...rule, date: currentDue },
            undefined,
            rule.id,
          );
          triggeredAlerts.push(...alerts);
        }

        currentDue = getNextDueDate(currentDue, rule.frequency, rule.date);
      }

      await tx.runAsync('UPDATE recurrences SET next_date = ? WHERE id = ?', currentDue, rule.id);
    }

    return triggeredAlerts;
  });
}
