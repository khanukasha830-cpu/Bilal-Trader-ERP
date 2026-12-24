import { createClient } from '@libsql/client/web';
import { hashPassword } from './crypto.js';

let _turso = null;
let _tursoKey = '';

// D1-compatible adapter over Turso (libSQL) for Node hosts such as Vercel.
function tursoDB(env) {
  const pe = typeof process !== 'undefined' ? process.env : {};
  const url = env?.TURSO_DATABASE_URL || pe.TURSO_DATABASE_URL || '';
  const authToken = env?.TURSO_AUTH_TOKEN || pe.TURSO_AUTH_TOKEN || '';
  if (!url) throw new Error('Database is not configured. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.');
  const key = url + '|' + authToken;
  if (!_turso || _tursoKey !== key) {
    _turso = createClient({ url, authToken });
    _tursoKey = key;
  }
  const client = _turso;
  const toRows = (rs) => (rs.rows || []).map((r) => {
    const o = {};
    for (let i = 0; i < rs.columns.length; i++) o[rs.columns[i]] = r[i];
    return o;
  });
  const exec = async (sql, args) => {
    const rs = await client.execute({ sql, args });
    return {
      results: toRows(rs),
      meta: { changes: Number(rs.rowsAffected || 0), last_row_id: Number(rs.lastInsertRowid || 0) },
    };
  };
  const stmt = (sql, args = []) => ({
    sql, args,
    bind(...a) { return stmt(sql, a); },
    async all() { const r = await exec(sql, args); return { success: true, results: r.results, meta: r.meta }; },
    async first(col) {
      const r = await exec(sql, args);
      const row = r.results[0] || null;
      if (!row) return null;
      return col ? (row[col] ?? null) : row;
    },
    async run() { const r = await exec(sql, args); return { success: true, results: [], meta: r.meta }; },
  });
  return {
    prepare(sql) { return stmt(sql, []); },
    async batch(list) {
      const out = await client.batch(list.map((s) => ({ sql: s.sql, args: s.args || [] })), 'write');
      return out.map((rs) => ({
        success: true,
        results: rs.rows ? toRows(rs) : [],
        meta: { changes: Number(rs.rowsAffected || 0), last_row_id: Number(rs.lastInsertRowid || 0) },
      }));
    },
  };
}

export function getDB(env) {
  if (env && env.DB) return env.DB;
  return tursoDB(env);
}

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'salesman',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER, username TEXT, action TEXT, detail TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS companies (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, code TEXT NOT NULL UNIQUE, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS areas (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS routes (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, area_id INTEGER);
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE, name TEXT NOT NULL, shop_name TEXT, phone TEXT, address TEXT,
  route_id INTEGER, opening_balance REAL DEFAULT 0, credit_limit REAL DEFAULT 0,
  discount_pct REAL DEFAULT 0, active INTEGER DEFAULT 1, created_at TEXT
);
CREATE TABLE IF NOT EXISTS suppliers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT, opening_balance REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS warehouses (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, address TEXT);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id INTEGER DEFAULT 1,
  sku TEXT UNIQUE NOT NULL, name TEXT NOT NULL, category TEXT, unit TEXT DEFAULT 'Bottle',
  pack_size INTEGER DEFAULT 1, purchase_rate REAL DEFAULT 0, sale_rate REAL DEFAULT 0,
  carton_rate REAL DEFAULT 0, active INTEGER DEFAULT 1, created_at TEXT
);
CREATE TABLE IF NOT EXISTS vans (id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT UNIQUE NOT NULL, model TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS salesmen (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, van_id INTEGER NOT NULL,
  salesman_id INTEGER NOT NULL, route_id INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS stock (
  id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL, loc_type TEXT NOT NULL,
  loc_id INTEGER NOT NULL, qty REAL NOT NULL DEFAULT 0,
  UNIQUE(product_id, loc_type, loc_id)
);
CREATE TABLE IF NOT EXISTS stock_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, product_id INTEGER, loc_type TEXT, loc_id INTEGER,
  qty REAL NOT NULL, rate REAL DEFAULT 0, value REAL DEFAULT 0, type TEXT, ref_type TEXT, ref_id INTEGER,
  narration TEXT, batch_id INTEGER, created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER DEFAULT 1, date TEXT NOT NULL, supplier_id INTEGER, invoice_no TEXT,
  total REAL DEFAULT 0, paid REAL DEFAULT 0, notes TEXT, created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS purchase_items (id INTEGER PRIMARY KEY AUTOINCREMENT, purchase_id INTEGER, product_id INTEGER, qty REAL, free_qty REAL DEFAULT 0, rate REAL, amount REAL, batch_number TEXT, expiry_date TEXT, batch_id INTEGER);
CREATE TABLE IF NOT EXISTS batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER NOT NULL, batch_number TEXT, expiry_date TEXT,
  supplier_id INTEGER, purchase_id INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS stock_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT, batch_id INTEGER NOT NULL, loc_type TEXT NOT NULL, loc_id INTEGER NOT NULL,
  qty REAL NOT NULL DEFAULT 0, UNIQUE(batch_id, loc_type, loc_id)
);
CREATE TABLE IF NOT EXISTS purchase_returns (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, supplier_id INTEGER, product_id INTEGER, batch_id INTEGER,
  qty REAL, rate REAL, amount REAL, reason TEXT, status TEXT DEFAULT 'pending', created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS settlement_faulty (
  id INTEGER PRIMARY KEY AUTOINCREMENT, settlement_id INTEGER, product_id INTEGER, batch_id INTEGER,
  qty REAL, rate REAL, value REAL, created_at TEXT
);
CREATE TABLE IF NOT EXISTS stock_adjustments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, product_id INTEGER, loc_type TEXT, loc_id INTEGER,
  type TEXT, qty REAL, rate REAL, value REAL, notes TEXT, batch_id INTEGER, created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS issuances (
  id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER DEFAULT 1, date TEXT NOT NULL, van_id INTEGER, salesman_id INTEGER, route_id INTEGER,
  warehouse_id INTEGER, total_value REAL DEFAULT 0, total_qty REAL DEFAULT 0, empty_issued INTEGER DEFAULT 0, notes TEXT,
  created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS issuance_items (id INTEGER PRIMARY KEY AUTOINCREMENT, issuance_id INTEGER, product_id INTEGER, qty REAL, rate REAL, value REAL, batch_id INTEGER);
CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER DEFAULT 1, date TEXT NOT NULL, invoice_no TEXT UNIQUE, customer_id INTEGER,
  channel TEXT DEFAULT 'counter', subtotal REAL, discount REAL, total REAL, paid REAL, credit REAL,
  payment_mode TEXT, loc_type TEXT, loc_id INTEGER, created_by INTEGER, created_at TEXT, note TEXT
);
CREATE TABLE IF NOT EXISTS sale_items (id INTEGER PRIMARY KEY AUTOINCREMENT, sale_id INTEGER, product_id INTEGER, qty REAL, rate REAL, amount REAL, cost_rate REAL);
CREATE TABLE IF NOT EXISTS settlements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER DEFAULT 1, date TEXT NOT NULL, van_id INTEGER, salesman_id INTEGER, route_id INTEGER,
  issuance_id INTEGER UNIQUE, sales_value REAL DEFAULT 0, cost_value REAL DEFAULT 0,
  discount_type TEXT DEFAULT 'rs', discount_input REAL DEFAULT 0, discount REAL DEFAULT 0,
  credit_sales REAL DEFAULT 0, cash_sales REAL DEFAULT 0, recovery REAL DEFAULT 0, fuel REAL DEFAULT 0, other_expense REAL DEFAULT 0,
  expenses REAL DEFAULT 0, prev_outstanding REAL DEFAULT 0, total_receivable REAL DEFAULT 0,
  cash_received REAL DEFAULT 0, closing_balance REAL DEFAULT 0,
  empty_issued INTEGER DEFAULT 0, empty_returned INTEGER DEFAULT 0, empty_missing INTEGER DEFAULT 0,
  empty_rate REAL DEFAULT 0, empty_charge REAL DEFAULT 0, empty_counter INTEGER DEFAULT 0, status TEXT DEFAULT 'draft', notes TEXT,
  created_by INTEGER, posted_by INTEGER, posted_at TEXT, created_at TEXT
);
CREATE TABLE IF NOT EXISTS vehicle_maintenance (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, van_id INTEGER NOT NULL, category TEXT,
  amount REAL DEFAULT 0, mode TEXT DEFAULT 'cash', notes TEXT, created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER DEFAULT 1, date TEXT NOT NULL, supplier_id INTEGER, claim_type TEXT,
  amount REAL DEFAULT 0, settled_amount REAL DEFAULT 0, status TEXT DEFAULT 'pending', notes TEXT,
  created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'Salesman',
  phone TEXT, monthly_salary REAL DEFAULT 0, salesman_id INTEGER, active INTEGER DEFAULT 1, created_at TEXT
);
CREATE TABLE IF NOT EXISTS staff_attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, staff_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'present',
  notes TEXT, UNIQUE(date, staff_id)
);
CREATE TABLE IF NOT EXISTS staff_advances (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, staff_id INTEGER NOT NULL, amount REAL DEFAULT 0,
  mode TEXT DEFAULT 'cash', notes TEXT, created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS staff_salaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT, month TEXT NOT NULL, staff_id INTEGER NOT NULL, base_salary REAL DEFAULT 0,
  advances_deducted REAL DEFAULT 0, shortfall_deducted REAL DEFAULT 0, net_paid REAL DEFAULT 0,
  mode TEXT DEFAULT 'cash', notes TEXT, created_by INTEGER, created_at TEXT, UNIQUE(month, staff_id)
);
CREATE TABLE IF NOT EXISTS settlement_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, settlement_id INTEGER, product_id INTEGER, issued_qty REAL,
  remaining_qty REAL, sold_qty REAL, rate REAL, cost_rate REAL, sold_value REAL, batch_id INTEGER
);
CREATE TABLE IF NOT EXISTS settlement_credits (id INTEGER PRIMARY KEY AUTOINCREMENT, settlement_id INTEGER, customer_id INTEGER, amount REAL);
CREATE TABLE IF NOT EXISTS settlement_recoveries (id INTEGER PRIMARY KEY AUTOINCREMENT, settlement_id INTEGER, customer_id INTEGER, amount REAL);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, company_id INTEGER DEFAULT 1, date TEXT NOT NULL, customer_id INTEGER, amount REAL, mode TEXT,
  ref TEXT, notes TEXT, source TEXT, created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT, van_id INTEGER, category TEXT, amount REAL, notes TEXT,
  created_by INTEGER, created_at TEXT
);
CREATE TABLE IF NOT EXISTS accounts (code TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journal (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, ref_type TEXT, ref_id INTEGER, narration TEXT, created_by INTEGER, created_at TEXT);
CREATE TABLE IF NOT EXISTS journal_lines (
  id INTEGER PRIMARY KEY AUTOINCREMENT, journal_id INTEGER, date TEXT, account_code TEXT,
  party_type TEXT, party_id INTEGER, debit REAL DEFAULT 0, credit REAL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_jl_party ON journal_lines (party_type, party_id);
CREATE INDEX IF NOT EXISTS idx_jl_acct ON journal_lines (account_code);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales (date);
CREATE INDEX IF NOT EXISTS idx_settle_date ON settlements (date);
CREATE TABLE IF NOT EXISTS leakage_months (
  month TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'open',
  closed_at TEXT,
  closed_by INTEGER
);
CREATE TABLE IF NOT EXISTS leakage_reconciliations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL UNIQUE,
  comp_received REAL DEFAULT 0,
  reconciled_by INTEGER,
  reconciled_at TEXT,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_leak_recon ON leakage_reconciliations (month);
`;

export const ACCOUNTS = [
  ['1000', 'Cash in Hand', 'asset'],
  ['1010', 'Bank Account', 'asset'],
  ['1100', 'Accounts Receivable - Customers', 'asset'],
  ['1150', 'Van Stock', 'asset'],
  ['1200', 'Warehouse Stock', 'asset'],
  ['1300', 'Receivable from Salesmen', 'asset'],
  ['2000', 'Accounts Payable - Suppliers', 'liability'],
  ['3000', "Owner's Capital", 'equity'],
  ['4000', 'Sales Revenue', 'income'],
  ['4010', 'Sales Discount', 'expense'],
  ['4020', 'Other Income', 'income'],
  ['5000', 'Cost of Goods Sold', 'expense'],
  ['6000', 'Fuel Expense', 'expense'],
  ['6010', 'Other Expenses', 'expense'],
  ['6020', 'Cash Short / Excess', 'expense'],
  ['6030', 'Damage & Stock Loss', 'expense'],
  ['6040', 'Vehicle Maintenance', 'expense'],
  ['6050', 'Staff Salaries & Wages', 'expense'],
  ['1310', 'Staff Advances', 'asset'],
  ['4030', 'Company Claims / Recoveries', 'income'],
];

export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function todayPK() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
}

export function shiftDate(iso, days) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function q(env, sql, ...args) {
  const res = await getDB(env).prepare(sql).bind(...args).all();
  return res.results || [];
}

export async function one(env, sql, ...args) {
  return await getDB(env).prepare(sql).bind(...args).first();
}

export async function run(env, sql, ...args) {
  return await getDB(env).prepare(sql).bind(...args).run();
}

export const forIn = (n) => Array.from({ length: n }, (_, i) => i);

export async function postJournal(env, { date, refType, refId, narration, lines, userId }) {
  const jr = await run(
    env,
    'INSERT INTO journal (date, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?)',
    date, refType, refId || null, narration || '', userId || null, new Date().toISOString()
  );
  const jid = jr.meta.last_row_id;
  const stmts = [];
  const db = getDB(env);
  for (const l of lines) {
    if (!l.debit && !l.credit) continue;
    stmts.push(
      db.prepare(
        'INSERT INTO journal_lines (journal_id, date, account_code, party_type, party_id, debit, credit) VALUES (?,?,?,?,?,?,?)'
      ).bind(jid, date, l.account, l.partyType || null, l.partyId || null, r2(l.debit || 0), r2(l.credit || 0))
    );
  }
  if (stmts.length) await db.batch(stmts);
  return jid;
}

export async function partyBalance(env, account, partyType, partyId) {
  const row = await one(
    env,
    'SELECT COALESCE(SUM(debit - credit), 0) AS bal FROM journal_lines WHERE account_code = ? AND party_type = ? AND party_id = ?',
    account, partyType, partyId
  );
  return r2(row?.bal || 0);
}

export const customerBalance = (env, id) => partyBalance(env, '1100', 'customer', id);
export const salesmanOutstanding = (env, id) => partyBalance(env, '1300', 'salesman', id);

export async function addStock(env, productId, locType, locId, delta) {
  await run(
    env,
    `INSERT INTO stock (product_id, loc_type, loc_id, qty) VALUES (?,?,?,?)
     ON CONFLICT(product_id, loc_type, loc_id) DO UPDATE SET qty = qty + excluded.qty`,
    productId, locType, locId, r2(delta)
  );
}

export async function stockQty(env, productId, locType, locId) {
  const row = await one(env, 'SELECT qty FROM stock WHERE product_id = ? AND loc_type = ? AND loc_id = ?', productId, locType, locId);
  return r2(row?.qty || 0);
}

export async function getOrCreateBatch(env, productId, batchNumber, expiryDate, supplierId, purchaseId) {
  const bn = (batchNumber || '').trim();
  const ed = (expiryDate || '').trim() || null;
  const existing = await one(env, 'SELECT id FROM batches WHERE product_id=? AND COALESCE(batch_number,\'\')=? AND COALESCE(expiry_date,\'\')=?', productId, bn, ed || '');
  if (existing) return existing.id;
  const r = await run(env, 'INSERT INTO batches (product_id, batch_number, expiry_date, supplier_id, purchase_id, created_at) VALUES (?,?,?,?,?,?)', productId, bn || null, ed, supplierId || null, purchaseId || null, new Date().toISOString());
  return r.meta.last_row_id;
}

export async function addBatchStock(env, batchId, locType, locId, delta) {
  await run(env,
    `INSERT INTO stock_batches (batch_id, loc_type, loc_id, qty) VALUES (?,?,?,?)
     ON CONFLICT(batch_id, loc_type, loc_id) DO UPDATE SET qty = qty + excluded.qty`,
    batchId, locType, locId, r2(delta)
  );
}

export async function batchStockQty(env, batchId, locType, locId) {
  const row = await one(env, 'SELECT qty FROM stock_batches WHERE batch_id = ? AND loc_type = ? AND loc_id = ?', batchId, locType, locId);
  return r2(row?.qty || 0);
}

export async function batchStockByProduct(env, productId, locType, locId) {
  return await q(env,
    `SELECT sb.batch_id, b.batch_number, b.expiry_date, sb.qty
     FROM stock_batches sb JOIN batches b ON b.id = sb.batch_id
     WHERE b.product_id = ? AND sb.loc_type = ? AND sb.loc_id = ? AND sb.qty <> 0
     ORDER BY b.expiry_date, b.batch_number`,
    productId, locType, locId
  );
}

export async function stockValue(env, locType, locId) {
  const rows = await q(
    env,
    `SELECT s.qty, p.purchase_rate FROM stock s JOIN products p ON p.id = s.product_id
     WHERE s.loc_type = ? AND s.loc_id = ?`,
    locType, locId
  );
  return r2(rows.reduce((t, x) => t + x.qty * x.purchase_rate, 0));
}

export async function logAction(env, userId, username, action, detail) {
  await run(
    env,
    'INSERT INTO logs (user_id, username, action, detail, created_at) VALUES (?,?,?,?,?)',
    userId || null, username || 'system', action, detail || '', new Date().toISOString()
  );
}

export async function ensureSchema(env) {
  const statements = SCHEMA.split(';').map((s) => s.trim()).filter(Boolean);
  const db = getDB(env);
  await db.batch(statements.map((s) => db.prepare(s)));
  const alters = [
    'ALTER TABLE issuances ADD COLUMN empty_issued INTEGER DEFAULT 0',
    'ALTER TABLE settlements ADD COLUMN empty_issued INTEGER DEFAULT 0',
    'ALTER TABLE settlements ADD COLUMN empty_returned INTEGER DEFAULT 0',
    'ALTER TABLE settlements ADD COLUMN empty_missing INTEGER DEFAULT 0',
    'ALTER TABLE settlements ADD COLUMN empty_rate REAL DEFAULT 0',
    'ALTER TABLE settlements ADD COLUMN empty_charge REAL DEFAULT 0',
    'ALTER TABLE settlements ADD COLUMN empty_counter INTEGER DEFAULT 0',
    "ALTER TABLE settlements ADD COLUMN discount_type TEXT DEFAULT 'rs'",
    'ALTER TABLE settlements ADD COLUMN discount_input REAL DEFAULT 0',
    'ALTER TABLE settlements ADD COLUMN discount REAL DEFAULT 0',
    'ALTER TABLE products ADD COLUMN company_id INTEGER DEFAULT 1',
    'ALTER TABLE purchases ADD COLUMN company_id INTEGER DEFAULT 1',
    'ALTER TABLE issuances ADD COLUMN company_id INTEGER DEFAULT 1',
    'ALTER TABLE sales ADD COLUMN company_id INTEGER DEFAULT 1',
    'ALTER TABLE settlements ADD COLUMN company_id INTEGER DEFAULT 1',
    'ALTER TABLE payments ADD COLUMN company_id INTEGER DEFAULT 1',
    'ALTER TABLE claims ADD COLUMN company_id INTEGER DEFAULT 1',
    'ALTER TABLE purchase_items ADD COLUMN batch_number TEXT',
    'ALTER TABLE purchase_items ADD COLUMN expiry_date TEXT',
    'ALTER TABLE purchase_items ADD COLUMN batch_id INTEGER',
    'ALTER TABLE issuance_items ADD COLUMN batch_id INTEGER',
    'ALTER TABLE settlement_items ADD COLUMN batch_id INTEGER',
    'ALTER TABLE stock_moves ADD COLUMN batch_id INTEGER',
    'ALTER TABLE stock_adjustments ADD COLUMN batch_id INTEGER',
    'ALTER TABLE purchase_items ADD COLUMN free_qty REAL DEFAULT 0',
  ];
  for (const sql of alters) {
    try { await run(env, sql); } catch {}
  }
  try {
    await run(env, "INSERT OR IGNORE INTO companies (id, name, code, active) VALUES (1, 'Cola Next', 'CN', 1)");
    await run(env, "INSERT OR IGNORE INTO companies (id, name, code, active) VALUES (2, 'Shezan', 'SHZ', 1)");
  } catch {}
  for (const [code, name, type] of ACCOUNTS) {
    try { await run(env, 'INSERT OR IGNORE INTO accounts (code, name, type) VALUES (?,?,?)', code, name, type); } catch {}
  }
  // Remove legacy UNIQUE(date, van_id) constraint so a van can do multiple trips in one day
  try {
    const issMeta = await one(env, "SELECT sql FROM sqlite_master WHERE type='table' AND name='issuances'");
    if (issMeta?.sql && issMeta.sql.includes('UNIQUE(date, van_id)')) {
      await db.batch([
        db.prepare(`CREATE TABLE issuances_mig (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, van_id INTEGER, salesman_id INTEGER, route_id INTEGER, warehouse_id INTEGER, total_value REAL DEFAULT 0, total_qty REAL DEFAULT 0, empty_issued INTEGER DEFAULT 0, notes TEXT, created_by INTEGER, created_at TEXT)`),
        db.prepare(`INSERT INTO issuances_mig (id, date, van_id, salesman_id, route_id, warehouse_id, total_value, total_qty, empty_issued, notes, created_by, created_at) SELECT id, date, van_id, salesman_id, route_id, warehouse_id, total_value, total_qty, COALESCE(empty_issued,0), notes, created_by, created_at FROM issuances`),
        db.prepare(`DROP TABLE issuances`),
        db.prepare(`ALTER TABLE issuances_mig RENAME TO issuances`),
      ]);
    }
    const stlMeta = await one(env, "SELECT sql FROM sqlite_master WHERE type='table' AND name='settlements'");
    if (stlMeta?.sql && stlMeta.sql.includes('UNIQUE(date, van_id)')) {
      await db.batch([
        db.prepare(`CREATE TABLE settlements_mig (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, van_id INTEGER, salesman_id INTEGER, route_id INTEGER, issuance_id INTEGER UNIQUE, sales_value REAL DEFAULT 0, cost_value REAL DEFAULT 0, discount_type TEXT DEFAULT 'rs', discount_input REAL DEFAULT 0, discount REAL DEFAULT 0, credit_sales REAL DEFAULT 0, cash_sales REAL DEFAULT 0, recovery REAL DEFAULT 0, fuel REAL DEFAULT 0, other_expense REAL DEFAULT 0, expenses REAL DEFAULT 0, prev_outstanding REAL DEFAULT 0, total_receivable REAL DEFAULT 0, cash_received REAL DEFAULT 0, closing_balance REAL DEFAULT 0, empty_issued INTEGER DEFAULT 0, empty_returned INTEGER DEFAULT 0, empty_missing INTEGER DEFAULT 0, empty_rate REAL DEFAULT 0, empty_charge REAL DEFAULT 0, empty_counter INTEGER DEFAULT 0, status TEXT DEFAULT 'draft', notes TEXT, created_by INTEGER, posted_by INTEGER, posted_at TEXT, created_at TEXT)`),
        db.prepare(`INSERT INTO settlements_mig (id, date, van_id, salesman_id, route_id, issuance_id, sales_value, cost_value, discount_type, discount_input, discount, credit_sales, cash_sales, recovery, fuel, other_expense, expenses, prev_outstanding, total_receivable, cash_received, closing_balance, empty_issued, empty_returned, empty_missing, empty_rate, empty_charge, empty_counter, status, notes, created_by, posted_by, posted_at, created_at) SELECT id, date, van_id, salesman_id, route_id, issuance_id, sales_value, cost_value, COALESCE(discount_type,'rs'), COALESCE(discount_input,0), COALESCE(discount,0), credit_sales, cash_sales, recovery, fuel, other_expense, expenses, prev_outstanding, total_receivable, cash_received, closing_balance, COALESCE(empty_issued,0), COALESCE(empty_returned,0), COALESCE(empty_missing,0), COALESCE(empty_rate,0), COALESCE(empty_charge,0), COALESCE(empty_counter,0), status, notes, created_by, posted_by, posted_at, created_at FROM settlements`),
        db.prepare(`DROP TABLE settlements`),
        db.prepare(`ALTER TABLE settlements_mig RENAME TO settlements`),
        db.prepare(`CREATE INDEX IF NOT EXISTS idx_settle_date ON settlements (date)`),
      ]);
    }
  } catch {}
  const row = await one(env, 'SELECT COUNT(*) AS n FROM users');
  if (!row || row.n === 0) await seed(env);
}

async function ins(env, sql, ...args) {
  const res = await run(env, sql, ...args);
  return res.meta.last_row_id;
}

async function seed(env) {
  const now = new Date().toISOString();
  const today = todayPK();

  for (const [code, name, type] of ACCOUNTS) {
    await run(env, 'INSERT OR IGNORE INTO accounts (code, name, type) VALUES (?,?,?)', code, name, type);
  }

  const users = [
    ['System Admin', 'admin', 'Admin@123', 'admin'],
    ['Sales Manager', 'manager', 'Manager@123', 'manager'],
    ['Accounts Officer', 'accounts', 'Accounts@123', 'accountant'],
    ['Salesman Login', 'salesman', 'Salesman@123', 'salesman'],
  ];
  for (const [name, username, pw, role] of users) {
    await run(env, 'INSERT INTO users (name, username, password_hash, role, active, created_at) VALUES (?,?,?,?,1,?)',
      name, username, await hashPassword(pw), role, now);
  }

  await run(env, 'INSERT INTO warehouses (name, address) VALUES (?,?)', 'Main Warehouse', 'Industrial Estate, Lahore');
  const areaA = await ins(env, 'INSERT INTO areas (name) VALUES (?)', 'Gulberg');
  const areaB = await ins(env, 'INSERT INTO areas (name) VALUES (?)', 'Model Town');
  const areaC = await ins(env, 'INSERT INTO areas (name) VALUES (?)', 'Johar Town');
  const r1 = await ins(env, 'INSERT INTO routes (name, area_id) VALUES (?,?)', 'R-01 Gulberg Main', areaA);
  const r2id = await ins(env, 'INSERT INTO routes (name, area_id) VALUES (?,?)', 'R-02 Liberty Market', areaA);
  const r3 = await ins(env, 'INSERT INTO routes (name, area_id) VALUES (?,?)', 'R-03 Model Town', areaB);
  const r4 = await ins(env, 'INSERT INTO routes (name, area_id) VALUES (?,?)', 'R-04 Johar Town', areaC);
  const r5 = await ins(env, 'INSERT INTO routes (name, area_id) VALUES (?,?)', 'R-05 Wapda Town', areaC);

  const prods = [
    ['CN-1500', 'Cola Next 1.5L', 'Cola', 'Bottle', 6, 60, 80, 480, 1500],
    ['CN-1000', 'Cola Next 1L', 'Cola', 'Bottle', 12, 45, 60, 720, 1200],
    ['CN-500', 'Cola Next 500ml', 'Cola', 'Bottle', 24, 30, 40, 960, 900],
    ['CN-250', 'Cola Next 250ml', 'Cola', 'Bottle', 24, 20, 25, 600, 800],
    ['CN-D500', 'Cola Next Diet 500ml', 'Cola', 'Bottle', 24, 30, 45, 1080, 500],
    ['OR-500', 'Next Orange 500ml', 'Orange', 'Bottle', 24, 30, 40, 960, 400],
    ['LM-500', 'Next Lemon 500ml', 'Lemon', 'Bottle', 24, 30, 40, 960, 400],
    ['WT-1500', 'Next Water 1.5L', 'Water', 'Bottle', 6, 25, 35, 210, 600],
    ['CN-CRT', 'Cola Next 1.5L Pet', 'Cola', 'Carton', 1, 360, 480, 480, 50],
    ['MN-500', 'Next Mango 500ml', 'Mango', 'Bottle', 24, 30, 40, 960, 300],
  ];
  const productIds = [];
  for (const [sku, name, cat, unit, pack, cost, sale, carton, qty] of prods) {
    const pid = await ins(env,
      'INSERT INTO products (sku, name, category, unit, pack_size, purchase_rate, sale_rate, carton_rate, active, created_at) VALUES (?,?,?,?,?,?,?,?,1,?)',
      sku, name, cat, unit, pack, cost, sale, carton, now);
    productIds.push(pid);
    await addStock(env, pid, 'warehouse', 1, qty);
  }

  const vans = [['Van 01', 'Suzuki Bolan'], ['Van 02', 'Suzuki Bolan'], ['Van 03', 'Toyota Hiace'], ['Van 04', 'Suzuki Ravi']];
  const vanIds = [];
  for (const [num, model] of vans) vanIds.push(await ins(env, 'INSERT INTO vans (number, model, active) VALUES (?,?,1)', num, model));

  const smen = [
    ['Ahmed Khan', '0300-1112233'],
    ['Bilal Hussain', '0301-4445566'],
    ['Usman Ali', '0302-7778899'],
    ['Kamran Shah', '0303-1234567'],
  ];
  const smIds = [];
  for (const [name, phone] of smen) smIds.push(await ins(env, 'INSERT INTO salesmen (name, phone, active) VALUES (?,?,1)', name, phone));

  const routesForVan = [r1, r2id, r3, r4];
  for (let i = 0; i < 4; i++) {
    await run(env, 'INSERT INTO assignments (date, van_id, salesman_id, route_id, created_at) VALUES (?,?,?,?,?)',
      today, vanIds[i], smIds[i], routesForVan[i], now);
  }

  const custs = [
    ['C-001', 'Al-Madina Store', 'Al-Madina Store', '0321-1111111', 'Main Boulevard, Gulberg', r1, 18000, 100000, 0],
    ['C-002', 'Khan Kiryana', 'Khan Kiryana', '0321-2222222', 'Liberty Market', r2id, 12000, 50000, 2],
    ['C-003', 'City Mart', 'City Mart', '0321-3333333', 'Model Town Link Road', r3, 25000, 150000, 5],
    ['C-004', 'Bismillah Traders', 'Bismillah Traders', '0321-4444444', 'Johar Town B-Block', r4, 8000, 40000, 0],
    ['C-005', 'New Punjab Store', 'New Punjab Store', '0321-5555555', 'Wapda Town', r5, 5000, 30000, 3],
    ['C-006', 'Royal Bakery', 'Royal Bakery', '0321-6666666', 'Gulberg III', r1, 0, 20000, 0],
    ['C-007', 'Shaheen Restaurant', 'Shaheen Restaurant', '0321-7777777', 'Model Town', r3, 0, 60000, 2],
    ['C-008', 'Green Valley Shop', 'Green Valley Shop', '0321-8888888', 'Johar Town', r4, 0, 25000, 0],
  ];
  const custIds = [];
  for (const [code, name, shop, phone, addr, route, opening, limit, disc] of custs) {
    custIds.push(await ins(env,
      'INSERT INTO customers (code, name, shop_name, phone, address, route_id, opening_balance, credit_limit, discount_pct, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,1,?)',
      code, name, shop, phone, addr, route, opening, limit, disc, now));
  }

  for (const s of [['Next Beverages (Pvt) Ltd', '042-111000111'], ['Metro Beverage Supply', '042-222333444']]) {
    await run(env, 'INSERT INTO suppliers (name, phone, opening_balance) VALUES (?,?,0)', s[0], s[1]);
  }

  // Opening balances journal
  const openLines = [
    { account: '1200', debit: 268000 },
    { account: '1300', partyType: 'salesman', partyId: smIds[0], debit: 5000 },
  ];
  const openBal = [18000, 12000, 25000, 8000, 5000, 0, 0, 0];
  custIds.forEach((cid, i) => {
    if (openBal[i]) openLines.push({ account: '1100', partyType: 'customer', partyId: cid, debit: openBal[i] });
  });
  openLines.push({ account: '3000', credit: 341000 });
  await postJournal(env, { date: shiftDate(today, -3), refType: 'opening', narration: 'Opening balances', lines: openLines });

  // Demo: van 01 issued 1000 x 1.5L, sold out, settled yesterday
  const y = shiftDate(today, -1);
  const van1 = vanIds[0];
  const p1 = productIds[0];
  const issId = await ins(env, 'INSERT INTO issuances (date, van_id, salesman_id, route_id, warehouse_id, total_value, total_qty, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    y, van1, smIds[0], r1, 1, 80000, 1000, 'Morning loading', 1, now);
  await run(env, 'INSERT INTO issuance_items (issuance_id, product_id, qty, rate, value) VALUES (?,?,?,?,?)', issId, p1, 1000, 80, 80000);
  await addStock(env, p1, 'warehouse', 1, -1000);
  await addStock(env, p1, 'van', van1, 1000);
  await run(env, 'INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    y, p1, 'van', van1, 1000, 60, 60000, 'issuance', 'issuance', issId, 'Issued to Van 01', 1, now);
  await run(env, 'INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    y, p1, 'warehouse', 1, -1000, 60, 60000, 'issuance', 'issuance', issId, 'Issued to Van 01', 1, now);
  await postJournal(env, {
    date: y, refType: 'issuance', refId: issId, narration: 'Morning stock issuance - Van 01',
    lines: [
      { account: '1150', partyType: 'van', partyId: van1, debit: 60000 },
      { account: '1200', credit: 60000 },
    ], userId: 1,
  });

  const setlId = await ins(env,
    `INSERT INTO settlements (date, van_id, salesman_id, route_id, issuance_id, sales_value, cost_value, credit_sales, cash_sales, recovery, fuel, other_expense, expenses, prev_outstanding, total_receivable, cash_received, closing_balance, status, notes, created_by, posted_by, posted_at, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    y, van1, smIds[0], r1, issId, 80000, 60000, 20000, 60000, 15000, 3000, 0, 3000, 5000, 77000, 75000, 2000, 'posted', 'Demo settlement', 1, 1, now, now);
  await run(env, 'INSERT INTO settlement_items (settlement_id, product_id, issued_qty, remaining_qty, sold_qty, rate, cost_rate, sold_value) VALUES (?,?,?,?,?,?,?,?)',
    setlId, p1, 1000, 0, 1000, 80, 60, 80000);
  await run(env, 'INSERT INTO settlement_credits (settlement_id, customer_id, amount) VALUES (?,?,?)', setlId, custIds[0], 12000);
  await run(env, 'INSERT INTO settlement_credits (settlement_id, customer_id, amount) VALUES (?,?,?)', setlId, custIds[1], 8000);
  await run(env, 'INSERT INTO settlement_recoveries (settlement_id, customer_id, amount) VALUES (?,?,?)', setlId, custIds[2], 15000);
  await addStock(env, p1, 'van', van1, -1000);
  await run(env, 'INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    y, p1, 'van', van1, -1000, 80, 80000, 'sale', 'settlement', setlId, 'Spot sales - Van 01', 1, now);
  await postJournal(env, {
    date: y, refType: 'settlement', refId: setlId, narration: 'Van settlement - Van 01',
    lines: [
      { account: '1300', partyType: 'salesman', partyId: smIds[0], debit: 60000 },
      { account: '1100', partyType: 'customer', partyId: custIds[0], debit: 12000 },
      { account: '1100', partyType: 'customer', partyId: custIds[1], debit: 8000 },
      { account: '4000', credit: 80000 },
      { account: '1300', partyType: 'salesman', partyId: smIds[0], debit: 15000 },
      { account: '1100', partyType: 'customer', partyId: custIds[2], credit: 15000 },
      { account: '6000', debit: 3000 },
      { account: '1300', partyType: 'salesman', partyId: smIds[0], credit: 3000 },
      { account: '1000', debit: 75000 },
      { account: '1300', partyType: 'salesman', partyId: smIds[0], credit: 75000 },
      { account: '5000', debit: 60000 },
      { account: '1150', partyType: 'van', partyId: van1, credit: 60000 },
    ], userId: 1,
  });

  await logAction(env, 1, 'admin', 'seed', 'Company data initialized with demo records');
}
