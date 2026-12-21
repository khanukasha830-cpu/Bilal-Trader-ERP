import { one, q, r2 } from './db.js';

export const num = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

export const money = (v) => 'Rs ' + r2(num(v)).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const amount = (v) => r2(num(v)).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const qty = (v) => num(v).toLocaleString('en-US', { maximumFractionDigits: 2 });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function niceDate(iso) {
  if (!iso) return '-';
  const [y, m, d] = String(iso).split('-');
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[Number(m) - 1] || m} ${y}`;
}

export function fromQuery(c, key, fallback = '') {
  const v = c.req.query(key);
  return v === undefined ? fallback : v;
}

export async function assignmentFor(env, date, vanId) {
  return await one(
    env,
    `SELECT a.*, s.name AS salesman_name, r.name AS route_name, v.number AS van_number
     FROM assignments a
     LEFT JOIN salesmen s ON s.id = a.salesman_id
     LEFT JOIN routes r ON r.id = a.route_id
     LEFT JOIN vans v ON v.id = a.van_id
     WHERE a.van_id = ? AND a.date <= ?
     ORDER BY a.date DESC, a.id DESC LIMIT 1`,
    vanId, date
  );
}

export async function getIssuance(env, date, vanId) {
  const head = await one(env, 'SELECT * FROM issuances WHERE date = ? AND van_id = ?', date, vanId);
  if (!head) return null;
  head.items = await q(
    env,
    `SELECT ii.*, p.name, p.sku, p.purchase_rate FROM issuance_items ii
     JOIN products p ON p.id = ii.product_id WHERE ii.issuance_id = ? ORDER BY p.name`,
    head.id
  );
  return head;
}

export async function nextNo(env, table, prefix, date) {
  const row = await one(env, `SELECT COUNT(*) AS n FROM ${table} WHERE date = ?`, date);
  const compact = String(date).replaceAll('-', '');
  return `${prefix}-${compact}-${String((row?.n || 0) + 1).padStart(4, '0')}`;
}

export function flashFrom(c) {
  return { ok: c.req.query('ok') || '', err: c.req.query('err') || '' };
}

export function backWith(c, path, key, message) {
  const join = path.includes('?') ? '&' : '?';
  return c.redirect(`${path}${join}${key}=${encodeURIComponent(message)}`);
}

export function requirePositive(...values) {
  return values.every((v) => num(v) > 0);
}

// FIFO aging of customer receivable from ledger lines.
export function ageBuckets(lines) {
  const debits = [];
  let creditPool = 0;
  for (const l of lines) {
    if (l.debit > 0.009) debits.push({ date: l.date, remaining: l.debit });
    if (l.credit > 0.009) creditPool += l.credit;
  }
  for (const d of debits) {
    if (creditPool <= 0) break;
    const use = Math.min(d.remaining, creditPool);
    d.remaining = r2(d.remaining - use);
    creditPool = r2(creditPool - use);
  }
  const today = new Date();
  const buckets = { current: 0, d30: 0, d60: 0, d90: 0, old: 0 };
  for (const d of debits) {
    if (d.remaining <= 0.009) continue;
    const days = Math.floor((today - new Date(d.date + 'T00:00:00Z')) / 86400000);
    if (days <= 30) buckets.current += d.remaining;
    else if (days <= 60) buckets.d30 += d.remaining;
    else if (days <= 90) buckets.d60 += d.remaining;
    else if (days <= 180) buckets.d90 += d.remaining;
    else buckets.old += d.remaining;
  }
  for (const k of Object.keys(buckets)) buckets[k] = r2(buckets[k]);
  return buckets;
}

export async function customerAging(env, customerId) {
  const lines = await q(
    env,
    `SELECT date, debit, credit FROM journal_lines
     WHERE account_code = '1100' AND party_type = 'customer' AND party_id = ? ORDER BY date, id`,
    customerId
  );
  return ageBuckets(lines);
}
