-- supabase-setup.sql
-- Copiar y pegar en Supabase > SQL Editor > Run

-- Tabla de cuentas
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  balance NUMERIC DEFAULT 0,
  active BOOLEAN DEFAULT true,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Tabla de cajas (turnos)
CREATE TABLE IF NOT EXISTS shifts (
  id TEXT PRIMARY KEY,
  date TIMESTAMPTZ NOT NULL,
  status TEXT DEFAULT 'OPEN',
  opening_cash NUMERIC DEFAULT 0,
  opening_yape NUMERIC DEFAULT 0,
  expected_cash NUMERIC DEFAULT 0,
  expected_yape NUMERIC DEFAULT 0,
  real_cash NUMERIC,
  real_yape NUMERIC,
  cash_diff NUMERIC,
  yape_diff NUMERIC,
  opening_receivable NUMERIC DEFAULT 0,
  expected_receivable NUMERIC DEFAULT 0,
  real_receivable NUMERIC,
  receivable_diff NUMERIC,
  notes TEXT,
  opened_by TEXT,
  closed_by TEXT,
  opened_at TIMESTAMPTZ DEFAULT now(),
  closed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Tabla de movimientos
CREATE TABLE IF NOT EXISTS movements (
  id TEXT PRIMARY KEY,
  date TIMESTAMPTZ NOT NULL,
  time TEXT,
  type TEXT NOT NULL,
  account_id TEXT NOT NULL,
  method TEXT,
  category TEXT,
  amount NUMERIC NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'VALID',
  reference TEXT,
  created_by TEXT,
  shift_id TEXT,
  transfer_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Tabla de ventas consolidadas
CREATE TABLE IF NOT EXISTS sale_summaries (
  id TEXT PRIMARY KEY,
  date TIMESTAMPTZ NOT NULL,
  total_sales NUMERIC DEFAULT 0,
  cash_sales NUMERIC DEFAULT 0,
  yape_sales NUMERIC DEFAULT 0,
  other_sales NUMERIC DEFAULT 0,
  credit_sales NUMERIC DEFAULT 0,
  notes TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Tabla de usuarios (para login web)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT DEFAULT 'OPERATOR',
  active BOOLEAN DEFAULT true,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Habilitar Row Level Security (seguridad)
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Politicas: restringir acceso exclusivamente al rol service_role (backend)
DROP POLICY IF EXISTS "service_all_accounts" ON accounts;
DROP POLICY IF EXISTS "service_all_shifts" ON shifts;
DROP POLICY IF EXISTS "service_all_movements" ON movements;
DROP POLICY IF EXISTS "service_all_sales" ON sale_summaries;
DROP POLICY IF EXISTS "service_all_users" ON users;

CREATE POLICY "service_all_accounts" ON accounts FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_all_shifts" ON shifts FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_all_movements" ON movements FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_all_sales" ON sale_summaries FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "service_all_users" ON users FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Indices para consultas rapidas
CREATE INDEX IF NOT EXISTS idx_shifts_date ON shifts(date);
CREATE INDEX IF NOT EXISTS idx_shifts_status ON shifts(status);
CREATE INDEX IF NOT EXISTS idx_movements_shift ON movements(shift_id);
CREATE INDEX IF NOT EXISTS idx_movements_date ON movements(date);
CREATE INDEX IF NOT EXISTS idx_movements_status ON movements(status);
