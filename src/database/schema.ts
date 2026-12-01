const AMOUNT_CONSTRAINT =
  "INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991)";

const TYPE_CONSTRAINT = "TEXT NOT NULL CHECK(type IN ('INCOME','EXPENSE'))";

function buildIsoDateCheck(columnName: string): string {
  return (
    `length(${columnName})=10 ` +
    `AND ${columnName} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' ` +
    `AND date(${columnName},'+0 days') IS ${columnName}`
  );
}

const ENTRY_COLUMNS_SQL = `
  title TEXT NOT NULL CHECK(length(trim(title))>0),
  amount ${AMOUNT_CONSTRAINT},
  type ${TYPE_CONSTRAINT},
  category_id INTEGER NOT NULL,
  date TEXT NOT NULL CHECK(${buildIsoDateCheck('date')}),
  payment_method TEXT CHECK(payment_method IN ('Espèces','Carte','Virement') OR payment_method IS NULL),
  description TEXT
`;

const CATEGORY_FOREIGN_KEY_SQL =
  'FOREIGN KEY(category_id,type) REFERENCES categories(id,type) ON DELETE RESTRICT';

export const DATABASE_SCHEMA_SQL = `
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id>0),
  name TEXT NOT NULL CHECK(length(trim(name))>0),
  type ${TYPE_CONSTRAINT},
  color TEXT NOT NULL CHECK(length(color)=7 AND substr(color,1,1)='#' AND substr(color,2) NOT GLOB '*[^0-9a-fA-F]*'),
  icon TEXT NOT NULL CHECK(length(trim(icon))>0),
  UNIQUE(id,type),
  UNIQUE(type,name COLLATE NOCASE)
);

CREATE TABLE recurrences (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id>0),
  ${ENTRY_COLUMNS_SQL},
  frequency TEXT NOT NULL CHECK(frequency IN ('weekly','monthly')),
  next_date TEXT NOT NULL CHECK(${buildIsoDateCheck('next_date')} AND next_date>=date),
  ${CATEGORY_FOREIGN_KEY_SQL}
);

CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id>0),
  ${ENTRY_COLUMNS_SQL},
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  recurrence_id INTEGER REFERENCES recurrences(id) ON DELETE SET NULL,
  occurrence_date TEXT CHECK(occurrence_date IS NULL OR (${buildIsoDateCheck('occurrence_date')})),
  UNIQUE(recurrence_id,occurrence_date),
  ${CATEGORY_FOREIGN_KEY_SQL}
);

CREATE INDEX transactions_date ON transactions(date);
CREATE INDEX transactions_category_date ON transactions(category_id,date);

CREATE TABLE budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id>0),
  category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
  amount ${AMOUNT_CONSTRAINT},
  month INTEGER NOT NULL CHECK(typeof(month)='integer' AND month BETWEEN 1 AND 12),
  year INTEGER NOT NULL CHECK(typeof(year)='integer' AND year BETWEEN 1 AND 9999)
);

CREATE UNIQUE INDEX monthly_budget ON budgets(year, month, COALESCE(category_id,0));

CREATE TABLE preferences (
  id INTEGER PRIMARY KEY CHECK(id=1),
  theme TEXT NOT NULL CHECK(theme IN ('light','dark')),
  currency TEXT NOT NULL CHECK(length(currency)=3 AND currency NOT GLOB '*[^A-Z]*')
);
`;

export const INITIAL_CATEGORIES = {
  EXPENSE: [
    ['Alimentation', '#985465', 'food-apple'],
    ['Transport', '#476982', 'bus'],
    ['Logement', '#827248', 'home'],
    ['Santé', '#A34C55', 'medical-bag'],
    ['Éducation', '#4A6188', 'school'],
    ['Loisirs', '#886289', 'music'],
    ['Shopping', '#A56943', 'shopping'],
    ['Factures', '#586F78', 'receipt'],
    ['Autres', '#66686C', 'dots-horizontal'],
  ],
  INCOME: [
    ['Salaire', '#316E62', 'briefcase'],
    ['Freelance', '#456F80', 'laptop'],
    ['Investissement', '#4A7350', 'chart-line'],
    ['Prime', '#937032', 'star'],
    ['Aide financière', '#73617B', 'hand-heart'],
    ['Autres revenus', '#59686A', 'dots-horizontal'],
  ],
} as const;
