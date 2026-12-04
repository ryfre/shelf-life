-- Shelf Life database schema (PostgreSQL)
-- Money is stored as integer cents to avoid floating-point rounding errors.

CREATE TABLE IF NOT EXISTS products (
  id               SERIAL PRIMARY KEY,
  name             TEXT        NOT NULL,
  category         TEXT        NOT NULL,
  item_number      TEXT        NOT NULL UNIQUE,
  shelf_life_days  INTEGER     NOT NULL CHECK (shelf_life_days > 0),
  unit_price_cents INTEGER     NOT NULL CHECK (unit_price_cents >= 0),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A batch is one run of product put out on the floor with a single sell-by date.
CREATE TABLE IF NOT EXISTS batches (
  id           SERIAL PRIMARY KEY,
  product_id   INTEGER     NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity     INTEGER     NOT NULL CHECK (quantity >= 0),
  packed_on    DATE        NOT NULL,
  sell_by      DATE        NOT NULL,
  markdown_pct INTEGER     NOT NULL DEFAULT 0 CHECK (markdown_pct >= 0 AND markdown_pct <= 90),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS batches_sell_by_idx ON batches (sell_by);
CREATE INDEX IF NOT EXISTS batches_product_idx ON batches (product_id);

-- Shrink = product thrown away instead of sold. Value is captured at the time it's pulled.
CREATE TABLE IF NOT EXISTS shrink_entries (
  id          SERIAL PRIMARY KEY,
  product_id  INTEGER     NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  batch_id    INTEGER     REFERENCES batches(id) ON DELETE SET NULL,
  quantity    INTEGER     NOT NULL CHECK (quantity > 0),
  value_cents INTEGER     NOT NULL CHECK (value_cents >= 0),
  reason      TEXT        NOT NULL CHECK (reason IN ('expired', 'damaged', 'quality', 'other')),
  recorded_on DATE        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shrink_recorded_on_idx ON shrink_entries (recorded_on);
