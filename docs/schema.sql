-- Schéma physique utilisé dans le carnet.
PRAGMA foreign_keys = ON;
CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id>0),
  name TEXT NOT NULL CHECK(length(trim(name))>0),
  type TEXT NOT NULL CHECK(type IN ('INCOME','EXPENSE')),
  color TEXT NOT NULL CHECK(length(color)=7 AND substr(color,1,1)='#' AND substr(color,2) NOT GLOB '*[^0-9a-fA-F]*'),
  icon TEXT NOT NULL CHECK(length(trim(icon))>0),
  UNIQUE(id,type), UNIQUE(type,name COLLATE NOCASE)
);
CREATE TABLE recurrences (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id>0),
  
  title TEXT NOT NULL CHECK(length(trim(title))>0),
  amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991),
  type TEXT NOT NULL CHECK(type IN ('INCOME','EXPENSE')),
  category_id INTEGER NOT NULL,
  date TEXT NOT NULL CHECK(length(date)=10 AND date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(date,'+0 days') IS date),
  payment_method TEXT CHECK(payment_method IN ('Espèces','Carte','Virement') OR payment_method IS NULL),
  description TEXT,
  frequency TEXT NOT NULL CHECK(frequency IN ('weekly','monthly')),
  next_date TEXT NOT NULL CHECK(length(next_date)=10 AND next_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(next_date,'+0 days') IS next_date AND next_date>=date),
  FOREIGN KEY(category_id,type) REFERENCES categories(id,type) ON DELETE RESTRICT
);
CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id>0),
  
  title TEXT NOT NULL CHECK(length(trim(title))>0),
  amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991),
  type TEXT NOT NULL CHECK(type IN ('INCOME','EXPENSE')),
  category_id INTEGER NOT NULL,
  date TEXT NOT NULL CHECK(length(date)=10 AND date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(date,'+0 days') IS date),
  payment_method TEXT CHECK(payment_method IN ('Espèces','Carte','Virement') OR payment_method IS NULL),
  description TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  recurrence_id INTEGER REFERENCES recurrences(id) ON DELETE SET NULL,
  occurrence_date TEXT CHECK(occurrence_date IS NULL OR (length(occurrence_date)=10 AND occurrence_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(occurrence_date,'+0 days') IS occurrence_date)),
  UNIQUE(recurrence_id,occurrence_date),
  FOREIGN KEY(category_id,type) REFERENCES categories(id,type) ON DELETE RESTRICT
);
CREATE INDEX transactions_date ON transactions(date);
CREATE INDEX transactions_category_date ON transactions(category_id,date);
CREATE TABLE budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id>0),
  category_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
  amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991),
  month INTEGER NOT NULL CHECK(typeof(month)='integer' AND month BETWEEN 1 AND 12),
  year INTEGER NOT NULL CHECK(typeof(year)='integer' AND year BETWEEN 1 AND 9999)
);
CREATE UNIQUE INDEX monthly_budget ON budgets(year, month, COALESCE(category_id,0));
CREATE TABLE preferences (
  id INTEGER PRIMARY KEY CHECK(id=1),
  theme TEXT NOT NULL CHECK(theme IN ('light','dark')),
  currency TEXT NOT NULL CHECK(length(currency)=3 AND currency NOT GLOB '*[^A-Z]*')
);
