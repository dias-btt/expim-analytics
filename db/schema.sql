-- EXPIM Commerce Intelligence — executable SQLite schema (idempotent).
-- Money: INTEGER kopecks. Dates: TEXT 'YYYY-MM-DD' (ISO, sortable). Year assumption for the seed: 2026.
PRAGMA foreign_keys = ON;

-- Canonical products: one internal id shared by all marketplaces.
CREATE TABLE IF NOT EXISTS products (
  id         TEXT PRIMARY KEY,                         -- canonical internal id, e.g. 'PRD-A'
  name       TEXT NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS marketplaces (
  id   INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (code = lower(code)),  -- 'ozon', 'wb'
  name TEXT NOT NULL UNIQUE
);

-- Marketplace-specific identifiers of a canonical product (SKU / nmId / offer_id ...).
CREATE TABLE IF NOT EXISTS marketplace_listings (
  id             INTEGER PRIMARY KEY,
  product_id     TEXT    NOT NULL REFERENCES products(id),
  marketplace_id INTEGER NOT NULL REFERENCES marketplaces(id),
  external_id    TEXT,                                   -- NULL until integration provides it
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (product_id, marketplace_id),
  UNIQUE (marketplace_id, external_id)                   -- NULLs are allowed multiple times
);

-- Purchase lots (receipts). One row = one FIFO layer.
CREATE TABLE IF NOT EXISTS purchase_lots (
  id            INTEGER PRIMARY KEY,                     -- also the stable tie-breaker
  product_id    TEXT    NOT NULL REFERENCES products(id),
  received_on   TEXT    NOT NULL CHECK (received_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  quantity      INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost_kop INTEGER NOT NULL CHECK (unit_cost_kop >= 0),
  source_ref    TEXT UNIQUE,                             -- idempotency key (seed / import / future procurement)
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_lots_product_date ON purchase_lots(product_id, received_on, id);

CREATE TABLE IF NOT EXISTS sales (
  id             INTEGER PRIMARY KEY,
  product_id     TEXT    NOT NULL REFERENCES products(id),
  marketplace_id INTEGER NOT NULL REFERENCES marketplaces(id),
  listing_id     INTEGER REFERENCES marketplace_listings(id),
  sold_on        TEXT    NOT NULL CHECK (sold_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  quantity       INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_kop INTEGER NOT NULL CHECK (unit_price_kop >= 0),
  source_ref     TEXT,                                   -- marketplace operation id (idempotency)
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (marketplace_id, source_ref)
);
CREATE INDEX IF NOT EXISTS idx_sales_product_date ON sales(product_id, sold_on, id);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sold_on);

-- FIFO result: which lot supplied how many units to which sale. Fully derived, rebuilt per product.
CREATE TABLE IF NOT EXISTS fifo_allocations (
  id            INTEGER PRIMARY KEY,
  sale_id       INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  lot_id        INTEGER NOT NULL REFERENCES purchase_lots(id),
  quantity      INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost_kop INTEGER NOT NULL CHECK (unit_cost_kop >= 0),  -- snapshot of lot cost at allocation
  UNIQUE (sale_id, lot_id)
);
CREATE INDEX IF NOT EXISTS idx_alloc_lot ON fifo_allocations(lot_id);

CREATE TABLE IF NOT EXISTS expense_types (
  code  TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  sort  INTEGER NOT NULL
);

-- Expenses attributed to a whole sale (not per unit). One row per (sale, type).
CREATE TABLE IF NOT EXISTS sale_expenses (
  id           INTEGER PRIMARY KEY,
  sale_id      INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  expense_type TEXT    NOT NULL REFERENCES expense_types(code),
  amount_kop   INTEGER NOT NULL CHECK (amount_kop >= 0),
  UNIQUE (sale_id, expense_type)
);

-- DESIGN ONLY (not used by the prototype logic): returns restore the original lot cost.
CREATE TABLE IF NOT EXISTS returns (
  id            INTEGER PRIMARY KEY,
  sale_id       INTEGER NOT NULL REFERENCES sales(id),
  returned_on   TEXT    NOT NULL,
  quantity      INTEGER NOT NULL CHECK (quantity > 0),
  refund_kop    INTEGER NOT NULL CHECK (refund_kop >= 0),
  source_ref    TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS return_restocks (
  id        INTEGER PRIMARY KEY,
  return_id INTEGER NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
  lot_id    INTEGER NOT NULL REFERENCES purchase_lots(id),   -- the ORIGINAL lot gets the units back
  quantity  INTEGER NOT NULL CHECK (quantity > 0)
);
