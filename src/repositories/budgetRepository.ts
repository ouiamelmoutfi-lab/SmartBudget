import { runInTransaction, runSerialized, type AppDatabase } from '../database/database.ts';
import type { Budget, BudgetAlert, BudgetInput } from '../models/types.ts';

export const BUDGET_SELECT_SQL = `
SELECT
  b.*,
  c.name AS category,
  COALESCE(SUM(t.amount), 0) AS spent,
  b.amount - COALESCE(SUM(t.amount), 0) AS remaining
FROM budgets b
LEFT JOIN categories c ON c.id = b.category_id
LEFT JOIN transactions t
  ON t.type = 'EXPENSE'
  AND t.date >= printf('%04d-%02d-01', b.year, b.month)
  AND t.date <= printf('%04d-%02d-31', b.year, b.month)
  AND (b.category_id IS NULL OR b.category_id = t.category_id)
`;

export function findBudgetsInTransaction(
  tx: AppDatabase,
  year: number,
  month: number,
): Promise<Budget[]> {
  const query = `${BUDGET_SELECT_SQL}
    WHERE b.year = ? AND b.month = ?
    GROUP BY b.id
    ORDER BY b.category_id IS NOT NULL, c.name`;
  return tx.getAllAsync<Budget>(query, year, month);
}

// Compare la consommation avant et après une opération pour ne notifier que les seuils nouvellement franchis (80 % et 100 %).
export function detectThresholdCrossings(
  before: Budget[],
  after: Budget[],
): BudgetAlert[] {
  const alerts: BudgetAlert[] = [];

  for (const current of after) {
    const previous = before.find((item) => item.id === current.id);

    for (const threshold of [80, 100] as const) {
      const wasBelow = !previous || previous.spent * 100 < previous.amount * threshold;
      const isAtOrAbove = current.spent * 100 >= current.amount * threshold;

      if (wasBelow && isAtOrAbove) {
        alerts.push({
          budgetId: current.id,
          name: current.category ?? 'Budget global',
          threshold,
          month: current.month,
          year: current.year,
        });
      }
    }
  }

  return alerts;
}

export function listBudgets(
  db: AppDatabase,
  year: number,
  month: number,
): Promise<Budget[]> {
  return runSerialized(db, () => findBudgetsInTransaction(db, year, month));
}

export function saveBudget(
  db: AppDatabase,
  input: BudgetInput,
  id?: number,
): Promise<BudgetAlert[]> {
  return runInTransaction(db, async (tx) => {
    const { year, month, amount, category_id } = input;

    if (category_id != null) {
      const expenseCategory = await tx.getFirstAsync(
        "SELECT 1 FROM categories WHERE id = ? AND type = 'EXPENSE'",
        category_id,
      );
      if (!expenseCategory) {
        throw new Error('Choisissez une catégorie de dépense.');
      }
    }

    const before = await findBudgetsInTransaction(tx, year, month);
    const duplicate = before.find((item) => item.category_id === category_id && item.id !== id);
    if (duplicate) {
      throw new Error('Un budget existe déjà pour ce mois et cette catégorie.');
    }

    if (id == null) {
      await tx.runAsync(
        'INSERT INTO budgets (category_id, amount, month, year) VALUES (?, ?, ?, ?)',
        category_id,
        amount,
        month,
        year,
      );
    } else {
      const result = await tx.runAsync(
        'UPDATE budgets SET category_id = ?, amount = ?, month = ?, year = ? WHERE id = ?',
        category_id,
        amount,
        month,
        year,
        id,
      );
      if (result.changes !== 1) {
        throw new Error('Élément introuvable.');
      }
    }

    const after = await findBudgetsInTransaction(tx, year, month);
    return detectThresholdCrossings(before, after);
  });
}

export function deleteBudget(db: AppDatabase, id: number): Promise<void> {
  return runInTransaction(db, async (tx) => {
    const result = await tx.runAsync('DELETE FROM budgets WHERE id = ?', id);
    if (result.changes !== 1) {
      throw new Error('Élément introuvable.');
    }
  });
}
