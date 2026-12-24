import { one, q, r2, todayPK, shiftDate } from './db.js';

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

export async function getIssuance(env, date, vanId, issuanceId = 0) {
  const head = issuanceId > 0
    ? await one(env, 'SELECT * FROM issuances WHERE id = ?', issuanceId)
    : (await one(env, `SELECT i.* FROM issuances i WHERE i.date = ? AND i.van_id = ?
        AND NOT EXISTS(SELECT 1 FROM settlements st WHERE st.issuance_id = i.id)
        ORDER BY i.id ASC LIMIT 1`, date, vanId)
      || await one(env, 'SELECT * FROM issuances WHERE date = ? AND van_id = ? ORDER BY id DESC LIMIT 1', date, vanId));
  if (!head) return null;
  head.items = await q(
    env,
    `SELECT ii.product_id, SUM(ii.qty) AS qty, ii.rate, ii.batch_id, p.name, p.sku, p.purchase_rate FROM issuance_items ii
     JOIN products p ON p.id = ii.product_id WHERE ii.issuance_id = ? GROUP BY ii.product_id ORDER BY p.name`,
    head.id
  );
  return head;
}

export async function getIssuancesForVan(env, date, vanId) {
  return await q(
    env,
    `SELECT i.*, (SELECT st.id FROM settlements st WHERE st.issuance_id = i.id LIMIT 1) AS settlement_id
     FROM issuances i WHERE i.date = ? AND i.van_id = ? ORDER BY i.id ASC`,
    date, vanId
  );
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

// Unpaid customer bills (debit lines in receivable ledger) whose due date has passed, FIFO.
// A bill gets 7 days to pay (bill date counts as day 1): bill on 21 is due on 27.
// It shows as overdue only after the due date passes (28 onwards).
export async function overdueBills(env, termDays = 7) {
  const today = todayPK();
  const rows = await q(
    env,
    `SELECT jl.id, jl.date, jl.debit, jl.credit, jl.party_id,
        cu.name, cu.code, j.ref_type, j.ref_id, j.narration, s.invoice_no
     FROM journal_lines jl JOIN journal j ON j.id = jl.journal_id
     LEFT JOIN customers cu ON cu.id = jl.party_id
     LEFT JOIN sales s ON j.ref_type = 'sale' AND s.id = j.ref_id
     WHERE jl.account_code = '1100' AND jl.party_type = 'customer' AND jl.party_id IS NOT NULL
     ORDER BY jl.date, jl.id`
  );
  const byCustomer = new Map();
  for (const l of rows) {
    if (!byCustomer.has(l.party_id)) byCustomer.set(l.party_id, []);
    byCustomer.get(l.party_id).push(l);
  }
  const bills = [];
  const todayTime = new Date(today + 'T00:00:00Z').getTime();
  for (const lines of byCustomer.values()) {
    const debits = [];
    let creditPool = 0;
    for (const l of lines) {
      if (num(l.debit) > 0.009) debits.push({ ...l, remaining: num(l.debit) });
      if (num(l.credit) > 0.009) creditPool += num(l.credit);
    }
    for (const d of debits) {
      if (creditPool <= 0) break;
      const use = Math.min(d.remaining, creditPool);
      d.remaining = r2(d.remaining - use);
      creditPool = r2(creditPool - use);
    }
    for (const d of debits) {
      if (d.remaining <= 0.009) continue;
      const age = Math.floor((todayTime - new Date(d.date + 'T00:00:00Z').getTime()) / 86400000);
      const dueDate = shiftDate(d.date, termDays - 1);
      if (today <= dueDate) continue;
      let label = d.invoice_no || d.narration || `Bill #${d.ref_id || d.id}`;
      if (!d.invoice_no && d.ref_type === 'settlement' && d.ref_id) label = `STL-${String(d.ref_id).padStart(4, '0')}`;
      bills.push({
        date: d.date, dueDate, days: age, daysLate: age - (termDays - 1), customerId: d.party_id,
        name: d.name || 'Unknown customer', code: d.code || '', label, amount: r2(d.remaining),
      });
    }
  }
  bills.sort((a, b) => b.daysLate - a.daysLate || b.amount - a.amount);
  const total = r2(bills.reduce((t, b) => t + b.amount, 0));
  return { today, termDays, count: bills.length, total, rows: bills };
}
