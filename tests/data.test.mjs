import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { initializeDatabase } from '../src/database/database.ts';
import { deleteBudget, listBudgets, saveBudget } from '../src/repositories/budgetRepository.ts';
import { deleteCategory, listCategories, saveCategory } from '../src/repositories/categoryRepository.ts';
import { getPreferences, updatePreferences } from '../src/repositories/preferenceRepository.ts';
import {
  deleteRecurrence,
  listRecurrences,
  processDueRecurrences,
  saveRecurrence,
} from '../src/repositories/recurrenceRepository.ts';
import { deleteEntry, listEntries, saveEntry } from '../src/repositories/transactionRepository.ts';
import { exportBackupJson, restoreBackupJson } from '../src/services/backupService.ts';
import { computeStatistics } from '../src/services/statisticsService.ts';
import { parseAmount } from '../src/utils/periods.ts';

function openTestDatabase(filePath = ':memory:') {
  const raw = new DatabaseSync(filePath);
  const unwrapParams = (args) => (args.length === 1 && Array.isArray(args[0]) ? args[0] : args);

  return {
    close: () => raw.close(),
    execAsync: async (sql) => raw.exec(sql),
    runAsync: async (sql, ...args) => raw.prepare(sql).run(...unwrapParams(args)),
    getFirstAsync: async (sql, ...args) => raw.prepare(sql).get(...unwrapParams(args)) ?? null,
    getAllAsync: async (sql, ...args) => raw.prepare(sql).all(...unwrapParams(args)),
  };
}

async function createFixture(t, filePath) {
  const db = openTestDatabase(filePath);
  t.after(() => db.close());
  await initializeDatabase(db);

  const categories = await listCategories(db);
  const categoryId = (name) => categories.find((cat) => cat.name === name).id;

  const makeExpense = (amount, overrides = {}) => ({
    title: 'Courses',
    amount,
    type: 'EXPENSE',
    category_id: categoryId('Alimentation'),
    date: '2026-12-07',
    payment_method: 'Carte',
    description: null,
    ...overrides,
  });

  const makeIncome = (amount, overrides = {}) =>
    makeExpense(amount, {
      type: 'INCOME',
      title: 'Salaire',
      category_id: categoryId('Salaire'),
      payment_method: null,
      ...overrides,
    });

  return { db, categoryId, makeExpense, makeIncome };
}

test('persistance réelle, initialisation répétable, modification et suppression', async (t) => {
  const tempDir = mkdtempSync(join(tmpdir(), 'carnet-'));
  t.after(() => rmSync(tempDir, { recursive: true, force: true }));

  const dbPath = join(tempDir, 'carnet.db');
  const { db, makeExpense, makeIncome } = await createFixture(t, dbPath);

  await saveEntry(db, makeIncome(100000));
  await saveEntry(db, makeExpense(25000));

  const reopened = openTestDatabase(dbPath);
  t.after(() => reopened.close());
  await initializeDatabase(reopened);

  assert.equal((await listCategories(reopened)).length, 15);
  assert.equal((await computeStatistics(reopened, 'month', '2026-12-01')).balance, 75000);

  const entries = await listEntries(reopened);
  assert.equal(entries.length, 2);

  const expense = entries.find((item) => item.type === 'EXPENSE');
  await saveEntry(reopened, makeExpense(20000), expense.id);
  assert.equal((await computeStatistics(reopened, 'day', '2026-12-07')).balance, 80000);

  const income = entries.find((item) => item.type === 'INCOME');
  await deleteEntry(db, income.id);

  const statsAfterDelete = await computeStatistics(reopened, 'month', '2026-12-05');
  assert.equal(statsAfterDelete.balance, -20000);
  assert.equal(statsAfterDelete.savingsRate, null);
});

test('historiques filtrés, périodes civiles, agrégations et courbe du solde', async (t) => {
  const { db, categoryId, makeExpense, makeIncome } = await createFixture(t);

  await saveEntry(db, makeIncome(100000, { date: '2026-11-30' }));
  await saveEntry(db, makeExpense(6000, { date: '2026-12-06', title: 'Courses 100%' }));
  await saveEntry(db, makeExpense(2000, { category_id: categoryId('Transport'), date: '2026-12-07', title: 'Bus' }));
  await saveEntry(db, makeExpense(4000, { date: '2026-12-08' }));

  assert.equal((await listEntries(db, { search: '100%' })).length, 1);

  const filtered = await listEntries(db, {
    from: '2026-12-01',
    to: '2026-12-31',
    sort: 'amount',
    direction: 'asc',
    type: 'EXPENSE',
    payment_method: 'Carte',
    category_id: categoryId('Alimentation'),
  });
  assert.deepEqual(
    filtered.map((item) => item.amount),
    [4000, 6000],
  );

  const week = await computeStatistics(db, 'week', '2026-12-09');
  assert.equal(week.from, '2026-12-07');
  assert.equal(week.to, '2026-12-13');
  assert.equal(week.expense, 6000);
  assert.equal(week.dailyAverage, 6000 / 7);
  assert.equal(week.topCategory, 'Alimentation');
  assert.equal(week.series[0].balance, 92000);
  assert.equal(week.series.at(-1).balance, 88000);

  const year = await computeStatistics(db, 'year', '2026-12-09');
  assert.equal(year.series.length, 12);
  assert.equal(year.savingsRate, 88);
  assert.equal(year.breakdown[0].amount, 10000);

  const leapFebruary = await computeStatistics(db, 'month', '2024-02-12');
  assert.equal(leapFebruary.series.length, 29);
});

test('budgets globaux et catégoriels, alertes de franchissement à la création et à la modification', async (t) => {
  const { db, categoryId, makeExpense } = await createFixture(t);
  const globalBudget = { amount: 10000, month: 12, year: 2026, category_id: null };

  await saveBudget(db, globalBudget);
  await saveBudget(db, { ...globalBudget, category_id: categoryId('Alimentation') });

  await assert.rejects(saveBudget(db, globalBudget));
  await assert.rejects(saveBudget(db, { ...globalBudget, category_id: categoryId('Salaire') }));

  assert.deepEqual(await saveEntry(db, makeExpense(7900)), []);
  assert.deepEqual(
    (await saveEntry(db, makeExpense(100))).map((alert) => alert.threshold),
    [80, 80],
  );

  const latest = (await listEntries(db))[0];
  assert.deepEqual(await saveEntry(db, makeExpense(110), latest.id), []);
  assert.deepEqual(
    (await saveEntry(db, makeExpense(2200), latest.id)).map((alert) => alert.threshold),
    [100, 100],
  );

  assert.equal((await listBudgets(db, 2026, 12))[0].remaining, -100);
  await deleteBudget(db, (await listBudgets(db, 2026, 12))[0].id);
  assert.equal((await listBudgets(db, 2026, 12)).length, 1);
});

test('clé étrangère composite, montants et dates invalides, réaffectation atomique', async (t) => {
  const { db, categoryId, makeExpense } = await createFixture(t);

  for (const invalidAmount of [0, -4, 1.5, NaN]) {
    await assert.rejects(saveEntry(db, makeExpense(invalidAmount)));
  }

  assert.equal(parseAmount('3,05'), 305);
  assert.equal(parseAmount('1.111'), null);

  await assert.rejects(saveEntry(db, makeExpense(2, { date: '2026-02-29' })));
  await assert.rejects(saveEntry(db, makeExpense(2, { category_id: categoryId('Salaire') })));

  await saveCategory(db, { name: 'Épicerie', type: 'EXPENSE', color: '#667788', icon: 'food' });
  const created = (await listCategories(db)).find((cat) => cat.name === 'Épicerie');
  await saveCategory(db, { ...created, name: 'Marché' }, created.id);
  await saveEntry(db, makeExpense(100, { category_id: created.id }));

  await assert.rejects(deleteCategory(db, created.id));
  await assert.rejects(deleteCategory(db, created.id, categoryId('Salaire')));

  await deleteCategory(db, created.id, categoryId('Alimentation'));
  assert.equal((await listEntries(db))[0].category, 'Alimentation');
});

test('récurrences mensuelles et hebdomadaires, rattrapage idempotent et transaction supprimée', async (t) => {
  const { db, makeExpense } = await createFixture(t);

  await saveRecurrence(db, makeExpense(100, { date: '2024-01-31' }), 'monthly');
  await Promise.all([
    processDueRecurrences(db, '2024-03-31'),
    processDueRecurrences(db, '2024-03-31'),
  ]);

  assert.deepEqual(
    (await listEntries(db)).map((item) => item.date),
    ['2024-03-31', '2024-02-29', '2024-01-31'],
  );

  const newest = (await listEntries(db))[0];
  await deleteEntry(db, newest.id);
  await processDueRecurrences(db, '2024-03-31');
  assert.equal((await listEntries(db)).length, 2);

  await saveRecurrence(db, makeExpense(200, { date: '2024-03-24' }), 'weekly');
  await processDueRecurrences(db, '2024-04-07');
  assert.equal((await listEntries(db)).length, 5);

  const rules = await listRecurrences(db);
  await deleteRecurrence(db, rules[0].id);
  assert.equal((await listEntries(db)).length, 5);
});

test('sauvegarde, rétablissement intégral et annulation en cas de fichier invalide', async (t) => {
  const { db, makeExpense } = await createFixture(t);

  await saveRecurrence(db, makeExpense(9100), 'weekly');
  await processDueRecurrences(db, '2026-12-07');
  await updatePreferences(db, { currency: 'EUR', theme: 'dark' });
  await saveBudget(db, { amount: 10000, month: 12, year: 2026, category_id: null });

  const backup = await exportBackupJson(db);
  const tampered = JSON.parse(backup);
  tampered.data.transactions[0].category_id = 999;

  await assert.rejects(restoreBackupJson(db, JSON.stringify(tampered)));
  assert.equal(await exportBackupJson(db), backup);

  await deleteEntry(db, (await listEntries(db))[0].id);
  await restoreBackupJson(db, backup);
  assert.equal(await exportBackupJson(db), backup);

  await processDueRecurrences(db, '2026-12-07');
  assert.equal((await listEntries(db)).length, 1);
  assert.equal((await getPreferences(db)).currency, 'EUR');
});

test('les séries de fin de calendrier restent bornées', async (t) => {
  const { db } = await createFixture(t);
  assert.equal((await computeStatistics(db, 'year', '9999-12-31')).series.length, 12);
  assert.equal((await computeStatistics(db, 'month', '9999-12-31')).series.length, 31);

  const endWeek = await computeStatistics(db, 'week', '9999-12-31');
  assert.equal(endWeek.to, '9999-12-31');
  assert.ok(endWeek.series.length <= 7);
});

test('réaffecter une catégorie alerte le budget de destination une seule fois', async (t) => {
  const { db, makeExpense, categoryId } = await createFixture(t);
  const destination = categoryId('Alimentation');
  const source = categoryId('Transport');

  await saveBudget(db, { amount: 10000, year: 2026, month: 12, category_id: destination });
  await saveEntry(db, makeExpense(6000));
  await saveEntry(db, makeExpense(4500, { category_id: source }));

  const alerts = await deleteCategory(db, source, destination);
  assert.deepEqual(
    alerts.map((alert) => alert.threshold),
    [80, 100],
  );
  assert.deepEqual(await saveEntry(db, makeExpense(500)), []);
});
