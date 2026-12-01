import { runSerialized, type AppDatabase } from '../database/database.ts';
import type {
  CategoryExpenseBreakdown,
  Statistics,
  StatisticsPeriod,
  StatisticsSeriesPoint,
} from '../models/types.ts';
import {
  addUtcDays,
  formatIsoDate,
  getPeriodRange,
  parseIsoDate,
} from '../utils/periods.ts';

interface BucketTotalsRow {
  bucket: string;
  income: number;
  expense: number;
}

export function computeStatistics(
  db: AppDatabase,
  period: StatisticsPeriod,
  anchorDate: string,
): Promise<Statistics> {
  const { from, to, days } = getPeriodRange(period, anchorDate);

  return runSerialized(db, async () => {
    const openingRow = await db.getFirstAsync<{ balance: number }>(
      `SELECT COALESCE(SUM(CASE type WHEN 'INCOME' THEN amount ELSE -amount END), 0) AS balance
       FROM transactions
       WHERE date < ?`,
      from,
    );

    const availableRow = await db.getFirstAsync<{ balance: number }>(
      `SELECT COALESCE(SUM(CASE type WHEN 'INCOME' THEN amount ELSE -amount END), 0) AS balance
       FROM transactions`,
    );

    const bucketExpression = period === 'year' ? "substr(date, 1, 7) || '-01'" : 'date';
    const groupedRows = await db.getAllAsync<BucketTotalsRow>(
      `SELECT
         ${bucketExpression} AS bucket,
         SUM(CASE type WHEN 'EXPENSE' THEN amount ELSE 0 END) AS expense,
         SUM(CASE type WHEN 'INCOME' THEN amount ELSE 0 END) AS income
       FROM transactions
       WHERE date BETWEEN ? AND ?
       GROUP BY bucket
       ORDER BY bucket`,
      from,
      to,
    );

    const breakdown = await db.getAllAsync<CategoryExpenseBreakdown>(
      `SELECT c.name, c.color, SUM(t.amount) AS amount
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.date BETWEEN ? AND ? AND t.type = 'EXPENSE'
       GROUP BY c.id
       ORDER BY amount DESC, c.name, c.id`,
      from,
      to,
    );

    const totalsByBucket = new Map(groupedRows.map((row) => [row.bucket, row]));
    const series: StatisticsSeriesPoint[] = [];

    let totalIncome = 0;
    let totalExpense = 0;
    let runningBalance = openingRow?.balance ?? 0;
    let cursorDate = parseIsoDate(from);
    const bucketCount = period === 'year' ? 12 : days;

    for (let index = 0; index < bucketCount; index++) {
      const dateKey = formatIsoDate(cursorDate);
      const row = totalsByBucket.get(dateKey);
      const bucketIncome = row?.income ?? 0;
      const bucketExpense = row?.expense ?? 0;

      totalIncome += bucketIncome;
      totalExpense += bucketExpense;
      runningBalance += bucketIncome - bucketExpense;

      const label =
        period === 'year'
          ? dateKey.slice(5, 7)
          : `${dateKey.slice(8)}/${dateKey.slice(5, 7)}`;

      series.push({
        date: dateKey,
        label,
        income: bucketIncome,
        expense: bucketExpense,
        balance: runningBalance,
      });

      if (period === 'year') {
        cursorDate.setUTCMonth(cursorDate.getUTCMonth() + 1);
      } else {
        cursorDate = addUtcDays(cursorDate, 1);
      }
    }

    const periodBalance = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? (periodBalance * 100) / totalIncome : null;

    return {
      from,
      to,
      income: totalIncome,
      expense: totalExpense,
      balance: periodBalance,
      availableBalance: availableRow?.balance ?? 0,
      savingsRate,
      dailyAverage: totalExpense / days,
      topCategory: breakdown[0]?.name ?? null,
      breakdown,
      series,
    };
  });
}
