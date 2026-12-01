export type TransactionType = 'INCOME' | 'EXPENSE';

export type PaymentMethod = 'Espèces' | 'Carte' | 'Virement';

export type StatisticsPeriod = 'day' | 'week' | 'month' | 'year';

export type RecurrenceFrequency = 'weekly' | 'monthly';

export type ThemeMode = 'light' | 'dark';

export interface CategoryInput {
  name: string;
  type: TransactionType;
  color: string;
  icon: string;
}

export interface Category extends CategoryInput {
  id: number;
}

export interface EntryInput {
  title: string;
  amount: number;
  type: TransactionType;
  category_id: number;
  date: string;
  payment_method: string | null;
  description: string | null;
}

export interface Entry extends EntryInput {
  id: number;
  category: string;
  color: string;
  icon: string;
  created_at: string;
}

export interface EntryFilters {
  search?: string;
  from?: string;
  to?: string;
  type?: TransactionType;
  category_id?: number;
  payment_method?: string;
  sort?: 'date' | 'amount';
  direction?: 'asc' | 'desc';
}

export interface BudgetInput {
  category_id: number | null;
  amount: number;
  month: number;
  year: number;
}

export interface Budget extends BudgetInput {
  id: number;
  category: string | null;
  spent: number;
  remaining: number;
}

export interface BudgetAlert {
  budgetId: number;
  name: string;
  threshold: 80 | 100;
  month: number;
  year: number;
}

export interface CategoryExpenseBreakdown {
  name: string;
  color: string;
  amount: number;
}

export interface StatisticsSeriesPoint {
  label: string;
  date: string;
  income: number;
  expense: number;
  balance: number;
}

export interface Statistics {
  from: string;
  to: string;
  income: number;
  expense: number;
  balance: number;
  availableBalance: number;
  savingsRate: number | null;
  dailyAverage: number;
  topCategory: string | null;
  breakdown: CategoryExpenseBreakdown[];
  series: StatisticsSeriesPoint[];
}

export interface Recurrence extends EntryInput {
  id: number;
  frequency: RecurrenceFrequency;
  next_date: string;
  category: string;
}

export interface Preferences {
  theme: ThemeMode;
  currency: string;
}
