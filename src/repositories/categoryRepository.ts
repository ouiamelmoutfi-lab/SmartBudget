import { runInTransaction, runSerialized, type AppDatabase } from '../database/database.ts';
import type { Budget, BudgetAlert, Category, CategoryInput } from '../models/types.ts';
import { BUDGET_SELECT_SQL, detectThresholdCrossings } from './budgetRepository.ts';

export function listCategories(db: AppDatabase): Promise<Category[]> {
  return runSerialized(db, () =>
    db.getAllAsync<Category>('SELECT * FROM categories ORDER BY type, name COLLATE NOCASE'),
  );
}

export function saveCategory(
  db: AppDatabase,
  input: CategoryInput,
  id?: number,
): Promise<void> {
  const { type, color, icon } = input;
  const trimmedName = input.name.trim();

  return runInTransaction(db, async (tx) => {
    if (id == null) {
      await tx.runAsync(
        'INSERT INTO categories (name, type, color, icon) VALUES (?, ?, ?, ?)',
        trimmedName,
        type,
        color,
        icon,
      );
      return;
    }

    if (type === 'INCOME') {
      const linkedBudget = await tx.getFirstAsync(
        'SELECT id FROM budgets WHERE category_id = ? LIMIT 1',
        id,
      );
      if (linkedBudget) {
        throw new Error('Cette catégorie est utilisée par un budget de dépenses.');
      }
    }

    const result = await tx.runAsync(
      'UPDATE categories SET name = ?, type = ?, color = ?, icon = ? WHERE id = ?',
      trimmedName,
      type,
      color,
      icon,
      id,
    );
    if (result.changes !== 1) {
      throw new Error('Élément introuvable.');
    }
  });
}

// Supprime une catégorie : bloque si elle est utilisée sans remplacement, sinon réaffecte toutes ses données dans une transaction.
export function deleteCategory(
  db: AppDatabase,
  id: number,
  replacementCategoryId?: number,
): Promise<BudgetAlert[]> {
  return runInTransaction(db, async (tx) => {
    let previousBudgets: Budget[] = [];

    if (replacementCategoryId != null) {
      const compatible = await tx.getFirstAsync(
        `SELECT 1
         FROM categories source
         JOIN categories target ON target.type = source.type
         WHERE source.id = ? AND target.id = ? AND source.id <> target.id`,
        id,
        replacementCategoryId,
      );
      if (!compatible) {
        throw new Error('Choisissez une autre catégorie du même type.');
      }

      const budgetConflict = await tx.getFirstAsync(
        `SELECT 1
         FROM budgets first_budget
         JOIN budgets second_budget
           ON first_budget.month = second_budget.month
           AND first_budget.year = second_budget.year
         WHERE first_budget.category_id = ? AND second_budget.category_id = ?
         LIMIT 1`,
        id,
        replacementCategoryId,
      );
      if (budgetConflict) {
        throw new Error(
          'Les deux catégories ont un budget pour le même mois. Modifiez les budgets avant la réaffectation.',
        );
      }

      previousBudgets = await tx.getAllAsync<Budget>(
        `${BUDGET_SELECT_SQL} WHERE b.category_id IN (?, ?) GROUP BY b.id`,
        id,
        replacementCategoryId,
      );

      for (const table of ['transactions', 'recurrences', 'budgets'] as const) {
        await tx.runAsync(
          `UPDATE ${table} SET category_id = ? WHERE category_id = ?`,
          replacementCategoryId,
          id,
        );
      }
    } else {
      const isReferenced = await tx.getFirstAsync(
        `SELECT 1
         WHERE EXISTS (SELECT 1 FROM transactions WHERE category_id = ?)
            OR EXISTS (SELECT 1 FROM recurrences WHERE category_id = ?)
            OR EXISTS (SELECT 1 FROM budgets WHERE category_id = ?)`,
        id,
        id,
        id,
      );
      if (isReferenced) {
        throw new Error('Cette catégorie est utilisée. Choisissez une catégorie de remplacement.');
      }
    }

    const deleted = await tx.runAsync('DELETE FROM categories WHERE id = ?', id);
    if (deleted.changes !== 1) {
      throw new Error('Élément introuvable.');
    }

    if (!previousBudgets.length || replacementCategoryId == null) {
      return [];
    }

    const updatedBudgets = await tx.getAllAsync<Budget>(
      `${BUDGET_SELECT_SQL} WHERE b.category_id = ? GROUP BY b.id`,
      replacementCategoryId,
    );
    return detectThresholdCrossings(previousBudgets, updatedBudgets);
  });
}
