import { runInTransaction, runSerialized, type AppDatabase } from '../database/database.ts';
import type { BudgetAlert, Entry, EntryFilters, EntryInput } from '../models/types.ts';
import { parseIsoDate } from '../utils/periods.ts';
import { detectThresholdCrossings, findBudgetsInTransaction } from './budgetRepository.ts';

const VALID_PAYMENT_METHODS = ['Espèces', 'Carte', 'Virement'];

const ENTRY_SELECT_SQL = `
SELECT
  t.*,
  c.name AS category,
  c.color,
  c.icon
FROM transactions t
JOIN categories c ON c.id = t.category_id
`;

export const ENTRY_COLUMNS_LIST =
  'title, amount, type, category_id, date, payment_method, description';

export function validateEntryInput(entry: EntryInput) {
  parseIsoDate(entry.date);

  if (!Number.isSafeInteger(entry.amount) || entry.amount <= 0) {
    throw new Error('Le montant doit être strictement positif, en centimes.');
  }

  const trimmedTitle = entry.title.trim();
  if (!trimmedTitle) {
    throw new Error('Indiquez le libellé.');
  }

  if (
    entry.type === 'EXPENSE' &&
    !VALID_PAYMENT_METHODS.includes(entry.payment_method ?? '')
  ) {
    throw new Error('Choisissez un mode de paiement.');
  }

  return [
    trimmedTitle,
    entry.amount,
    entry.type,
    entry.category_id,
    entry.date,
    entry.payment_method,
    entry.description,
  ] as const;
}

// Enregistre ou met à jour une écriture en centimes entiers, puis vérifie les seuils budgétaires du mois concerné.
export async function writeEntryInTransaction(
  tx: AppDatabase,
  entry: EntryInput,
  id?: number,
  recurrenceId?: number,
): Promise<BudgetAlert[]> {
  const values = validateEntryInput(entry);
  const year = Number(entry.date.slice(0, 4));
  const month = Number(entry.date.slice(5, 7));

  const budgetsBefore =
    entry.type === 'EXPENSE' ? await findBudgetsInTransaction(tx, year, month) : [];

  if (id == null) {
    await tx.runAsync(
      `INSERT INTO transactions (${ENTRY_COLUMNS_LIST}, recurrence_id, occurrence_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ...values,
      recurrenceId ?? null,
      recurrenceId == null ? null : entry.date,
    );
  } else {
    const result = await tx.runAsync(
      `UPDATE transactions
       SET title = ?, amount = ?, type = ?, category_id = ?, date = ?, payment_method = ?, description = ?
       WHERE id = ?`,
      ...values,
      id,
    );
    if (result.changes !== 1) {
      throw new Error('Élément introuvable.');
    }
  }

  if (!budgetsBefore.length) {
    return [];
  }

  const budgetsAfter = await findBudgetsInTransaction(tx, year, month);
  return detectThresholdCrossings(budgetsBefore, budgetsAfter);
}

export function listEntries(
  db: AppDatabase,
  filters: EntryFilters = {},
): Promise<Entry[]> {
  const conditions: string[] = [];
  const params: (string | number)[] = [];

  const appendCondition = (sql: string, value: string | number | undefined) => {
    if (value !== undefined && value !== '') {
      conditions.push(sql);
      params.push(value);
    }
  };

  appendCondition('t.date >= ?', filters.from);
  appendCondition('t.date <= ?', filters.to);
  appendCondition('t.type = ?', filters.type);
  appendCondition('t.category_id = ?', filters.category_id);
  appendCondition('t.payment_method = ?', filters.payment_method);

  if (filters.search?.trim()) {
    const escapedSearch = filters.search.trim().replace(/[!%_]/g, '!$&');
    const pattern = `%${escapedSearch}%`;
    conditions.push(
      "(t.title LIKE ? ESCAPE '!' OR IFNULL(t.description, '') LIKE ? ESCAPE '!' OR c.name LIKE ? ESCAPE '!')",
    );
    params.push(pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  const sortColumn = filters.sort === 'amount' ? 't.amount' : 't.date';
  const sortDirection = filters.direction === 'asc' ? 'ASC' : 'DESC';

  const query = `${ENTRY_SELECT_SQL}${whereClause} ORDER BY ${sortColumn} ${sortDirection}, t.id ${sortDirection}`;
  return runSerialized(db, () => db.getAllAsync<Entry>(query, params));
}

export function saveEntry(
  db: AppDatabase,
  entry: EntryInput,
  id?: number,
): Promise<BudgetAlert[]> {
  return runInTransaction(db, (tx) => writeEntryInTransaction(tx, entry, id));
}

export function deleteEntry(db: AppDatabase, id: number): Promise<void> {
  return runInTransaction(db, async (tx) => {
    const result = await tx.runAsync('DELETE FROM transactions WHERE id = ?', id);
    if (result.changes !== 1) {
      throw new Error('Élément introuvable.');
    }
  });
}
