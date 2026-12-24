import { html, raw } from 'hono/html';
import { q, one, r2, todayPK, shiftDate } from '../db.js';
import { num, money, amount, niceDate, customerAging } from '../lib.js';
import { layout, card, stat, field, badge, tableHead, emptyRow, iconSvg } from '../ui.js';

const TYPES = [
  ['summary', 'Daily Sales Summary'],
  ['product', 'Product-Wise Sales'],
  ['salesman', 'Salesman-Wise Sales & Recovery'],
  ['customer', 'Customer Credit & Recovery'],
  ['stock', 'Stock Issuance & Return'],
  ['shortage', 'Cash Shortage Report'],
  ['expense', 'Expense & Profit'],
];

export async function reportData(env, type, from, to) {
  if (type === 'product') {
    const rows = await q(env, `SELECT p.name, p.sku,
      COALESCE((SELECT SUM(si.qty) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE si.product_id=p.id AND s.date BETWEEN ? AND ?),0) AS cq,
      COALESCE((SELECT SUM(si.amount) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE si.product_id=p.id AND s.date BETWEEN ? AND ?),0) AS cv,
      COALESCE((SELECT SUM(sti.sold_qty) FROM settlement_items sti JOIN settlements st ON st.id=sti.settlement_id WHERE sti.product_id=p.id AND st.date BETWEEN ? AND ? AND st.status='posted'),0) AS sq,
      COALESCE((SELECT SUM(sti.sold_value) FROM settlement_items sti JOIN settlements st ON st.id=sti.settlement_id WHERE sti.product_id=p.id AND st.date BETWEEN ? AND ? AND st.status='posted'),0) AS sv
      FROM products p ORDER BY (cv + sv) DESC, p.name`, from, to, from, to, from, to, from, to);
    return {
      raw: rows,
      head: ['Product', 'SKU', 'Counter Qty', 'Counter Value', 'Spot Qty', 'Spot Value', 'Total Value'],
      rows: rows.map((r) => [r.name, r.sku, amount(r.cq), amount(r.cv), amount(r.sq), amount(r.sv), amount(num(r.cv) + num(r.sv))]),
      build: (rows2) => html`<table class="table"><thead>${tableHead(['Product', 'SKU', ['Counter Qty', 'num'], ['Counter Value', 'num'], ['Spot Qty', 'num'], ['Spot Value', 'num'], ['Total Value', 'num']])}</thead>
        <tbody>${rows2.map((r) => html`<tr><td>${r.name}</td><td class="mono small">${r.sku}</td>
          <td class="num mono">${amount(r.cq)}</td><td class="num mono">${amount(r.cv)}</td>
          <td class="num mono">${amount(r.sq)}</td><td class="num mono">${amount(r.sv)}</td>
          <td class="num mono"><b>${amount(num(r.cv) + num(r.sv))}</b></td></tr>`)}</tbody>
        <tfoot><tr><td colspan="2">Total</td><td class="num mono">${amount(rows2.reduce((t, r) => t + num(r.cq), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.cv), 0))}</td>
          <td class="num mono">${amount(rows2.reduce((t, r) => t + num(r.sq), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.sv), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.cv) + num(r.sv), 0))}</td></tr></tfoot></table>`,
    };
  }

  if (type === 'salesman') {
    const rows = await q(env, `SELECT sm.name, COUNT(st.id) AS n, SUM(st.sales_value) AS sales, SUM(st.cash_sales) AS cash,
        SUM(st.credit_sales) AS credit, SUM(st.recovery) AS recovery, SUM(st.expenses) AS expenses,
        SUM(st.cash_received) AS received, SUM(st.closing_balance) AS closing
      FROM settlements st JOIN salesmen sm ON sm.id=st.salesman_id
      WHERE st.date BETWEEN ? AND ? AND st.status='posted' GROUP BY sm.id ORDER BY sales DESC`, from, to);
    return {
      raw: rows,
      head: ['Salesman', 'Settlements', 'Net Sales', 'Cash Sales', 'Credit Sales', 'Recovery', 'Expenses', 'Cash Received', 'Closing'],
      rows: rows.map((r) => [r.name, r.n, amount(r.sales), amount(r.cash), amount(r.credit), amount(r.recovery), amount(r.expenses), amount(r.received), amount(r.closing)]),
      build: (rows2) => html`<table class="table"><thead>${tableHead(['Salesman', ['Settlements', 'num'], ['Net Sales', 'num'], ['Cash', 'num'], ['Credit', 'num'], ['Recovery', 'num'], ['Expenses', 'num'], ['Cash Recv.', 'num'], ['Closing', 'num']])}</thead>
        <tbody>${rows2.map((r) => html`<tr><td>${r.name}</td><td class="num">${r.n}</td><td class="num mono">${money(r.sales)}</td>
          <td class="num mono">${money(r.cash)}</td><td class="num mono">${money(r.credit)}</td><td class="num mono">${money(r.recovery)}</td>
          <td class="num mono">${money(r.expenses)}</td><td class="num mono">${money(r.received)}</td><td class="num mono">${money(r.closing)}</td></tr>`)}</tbody>
        <tfoot><tr><td colspan="2">Total</td><td class="num mono">${money(rows2.reduce((t, r) => t + num(r.sales), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.cash), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.credit), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.recovery), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.expenses), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.received), 0))}</td>
          <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.closing), 0))}</td></tr></tfoot></table>`,
    };
  }

  if (type === 'customer') {
    const rows = await q(env, `SELECT cu.id, cu.code, cu.name, r.name AS route,
        COALESCE((SELECT SUM(jl.debit-jl.credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) AS balance
      FROM customers cu LEFT JOIN routes r ON r.id=cu.route_id ORDER BY balance DESC`);
    const withAge = [];
    for (const r of rows) {
      const ag = await customerAging(env, r.id);
      withAge.push({ ...r, ag });
    }
    return {
      raw: withAge,
      head: ['Code', 'Customer', 'Route', 'Outstanding', '0-30', '31-60', '61-90', '91-180', '180+'],
      rows: withAge.map((r) => [r.code, r.name, r.route || '', amount(r.balance), amount(r.ag.current), amount(r.ag.d30), amount(r.ag.d60), amount(r.ag.d90), amount(r.ag.old)]),
      build: (rows2) => html`<table class="table"><thead>${tableHead(['Code', 'Customer', 'Route', ['Outstanding', 'num'], ['0-30', 'num'], ['31-60', 'num'], ['61-90', 'num'], ['91-180', 'num'], ['180+', 'num']])}</thead>
        <tbody>${rows2.map((r) => html`<tr><td class="mono">${r.code}</td><td>${r.name}</td><td class="small">${r.route || '-'}</td>
          <td class="num mono strong">${money(r.balance)}</td><td class="num mono">${amount(r.ag.current)}</td><td class="num mono">${amount(r.ag.d30)}</td>
          <td class="num mono">${amount(r.ag.d60)}</td><td class="num mono">${amount(r.ag.d90)}</td><td class="num mono">${amount(r.ag.old)}</td></tr>`)}</tbody>
        <tfoot><tr><td colspan="3">Total</td><td class="num mono">${money(rows2.reduce((t, r) => t + num(r.balance), 0))}</td>
          <td class="num mono">${amount(rows2.reduce((t, r) => t + r.ag.current, 0))}</td>
          <td class="num mono">${amount(rows2.reduce((t, r) => t + r.ag.d30, 0))}</td>
          <td class="num mono">${amount(rows2.reduce((t, r) => t + r.ag.d60, 0))}</td>
          <td class="num mono">${amount(rows2.reduce((t, r) => t + r.ag.d90, 0))}</td>
          <td class="num mono">${amount(rows2.reduce((t, r) => t + r.ag.old, 0))}</td></tr></tfoot></table>`,
    };
  }

  if (type === 'stock') {
    const rows = await q(env, `SELECT p.name, p.sku,
      COALESCE((SELECT SUM(ii.qty) FROM issuance_items ii JOIN issuances i ON i.id=ii.issuance_id WHERE ii.product_id=p.id AND i.date BETWEEN ? AND ?),0) AS issued,
      COALESCE((SELECT SUM(sti.sold_qty) FROM settlement_items sti JOIN settlements st ON st.id=sti.settlement_id WHERE sti.product_id=p.id AND st.date BETWEEN ? AND ? AND st.status='posted'),0) AS sold,
      COALESCE((SELECT SUM(sti.remaining_qty) FROM settlement_items sti JOIN settlements st ON st.id=sti.settlement_id WHERE sti.product_id=p.id AND st.date BETWEEN ? AND ? AND st.status='posted'),0) AS returned,
      COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) AS wh
      FROM products p ORDER BY p.name`, from, to, from, to, from, to);
    return {
      raw: rows,
      head: ['Product', 'SKU', 'Issued', 'Sold', 'Returned', 'Warehouse Balance'],
      rows: rows.map((r) => [r.name, r.sku, amount(r.issued), amount(r.sold), amount(r.returned), amount(r.wh)]),
      build: (rows2) => html`<table class="table"><thead>${tableHead(['Product', 'SKU', ['Issued', 'num'], ['Sold', 'num'], ['Returned', 'num'], ['Warehouse Balance', 'num']])}</thead>
        <tbody>${rows2.map((r) => html`<tr><td>${r.name}</td><td class="mono small">${r.sku}</td><td class="num mono">${amount(r.issued)}</td>
          <td class="num mono">${amount(r.sold)}</td><td class="num mono">${amount(r.returned)}</td><td class="num mono">${amount(r.wh)}</td></tr>`)}</tbody></table>`,
    };
  }

  if (type === 'shortage') {
    const rows = await q(env, `SELECT st.date, v.number, sm.name AS salesman, st.total_receivable, st.cash_received, st.closing_balance, st.status
      FROM settlements st LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id
      WHERE st.date BETWEEN ? AND ? AND st.status='posted' ORDER BY st.date DESC`, from, to);
    return {
      raw: rows,
      head: ['Date', 'Van', 'Salesman', 'Total Receivable', 'Cash Received', 'Short / Excess', 'Status'],
      rows: rows.map((r) => [r.date, r.number, r.salesman, amount(r.total_receivable), amount(r.cash_received), amount(r.closing_balance), r.status]),
      build: (rows2) => html`<table class="table"><thead>${tableHead(['Date', 'Van', 'Salesman', ['Total Receivable', 'num'], ['Cash Received', 'num'], ['Short / Excess', 'num'], 'Status'])}</thead>
        <tbody>${rows2.map((r) => html`<tr><td>${niceDate(r.date)}</td><td>${r.number}</td><td>${r.salesman}</td>
          <td class="num mono">${money(r.total_receivable)}</td><td class="num mono">${money(r.cash_received)}</td>
          <td class="num mono" style="color:${num(r.closing_balance) > 0 ? 'var(--red)' : 'var(--green)'}">${money(r.closing_balance)}</td>
          <td>${badge(r.status === 'posted' ? 'Posted' : 'Draft', r.status === 'posted' ? 'ok' : 'warn')}</td></tr>`)}</tbody>
        <tfoot><tr><td colspan="5">Total Cash Shortage</td><td class="num mono">${money(rows2.reduce((t, r) => t + Math.max(0, num(r.closing_balance)), 0))}</td><td></td></tr></tfoot></table>`,
    };
  }

  if (type === 'expense') {
    const rows = await q(env, `SELECT a.code, a.name,
      COALESCE(SUM(jl.debit-jl.credit),0) AS bal FROM accounts a LEFT JOIN journal_lines jl ON jl.account_code=a.code AND jl.date BETWEEN ? AND ?
      WHERE a.type='expense' GROUP BY a.code ORDER BY bal DESC`, from, to);
    const incomeRows = await q(env, `SELECT a.code, a.name, COALESCE(SUM(jl.credit-jl.debit),0) AS bal FROM accounts a LEFT JOIN journal_lines jl ON jl.account_code=a.code AND jl.date BETWEEN ? AND ?
      WHERE a.type='income' GROUP BY a.code ORDER BY bal DESC`, from, to);
    const expense = r2(rows.reduce((t, r) => t + num(r.bal), 0));
    const income = r2(incomeRows.reduce((t, r) => t + num(r.bal), 0));
    return {
      raw: rows,
      head: ['Account', 'Type', 'Amount'],
      rows: [...incomeRows.map((r) => [`${r.code} ${r.name}`, 'Income', amount(r.bal)]), ...rows.map((r) => [`${r.code} ${r.name}`, 'Expense', amount(r.bal)])],
      build: (rows2) => html`<table class="table">
        <thead>${tableHead(['Account', ['Amount', 'num']])}</thead>
        <tbody><tr><td colspan="2" class="strong">Income</td></tr>
          ${incomeRows.map((r) => html`<tr><td>${r.code} · ${r.name}</td><td class="num mono">${money(r.bal)}</td></tr>`)}
          <tr><td class="strong">Total Income</td><td class="num mono strong">${money(income)}</td></tr>
          <tr><td colspan="2" class="strong">Expenses</td></tr>
          ${rows.map((r) => html`<tr><td>${r.code} · ${r.name}</td><td class="num mono">${money(r.bal)}</td></tr>`)}
          <tr><td class="strong">Total Expenses</td><td class="num mono strong">${money(expense)}</td></tr></tbody>
        <tfoot><tr><td>Net Profit</td><td class="num mono">${money(income - expense)}</td></tr></tfoot></table>`,
    };
  }

  const rows = await q(env, `SELECT d.date,
      COALESCE((SELECT SUM(total) FROM sales WHERE date=d.date),0) AS counter,
      COALESCE((SELECT SUM(sales_value) FROM settlements WHERE date=d.date AND status='posted'),0) AS spot,
      COALESCE((SELECT SUM(cash_sales) FROM settlements WHERE date=d.date AND status='posted'),0) AS spot_cash,
      COALESCE((SELECT SUM(credit_sales) FROM settlements WHERE date=d.date AND status='posted'),0) AS credit,
      COALESCE((SELECT SUM(recovery) FROM settlements WHERE date=d.date AND status='posted'),0) AS recovery,
      COALESCE((SELECT SUM(expenses) FROM settlements WHERE date=d.date AND status='posted'),0) AS expenses,
      COALESCE((SELECT SUM(cash_received) FROM settlements WHERE date=d.date AND status='posted'),0) AS received
    FROM (SELECT date FROM sales WHERE date BETWEEN ? AND ? UNION SELECT date FROM settlements WHERE date BETWEEN ? AND ?) d
    ORDER BY d.date DESC`, from, to, from, to);
  return {
    raw: rows,
    head: ['Date', 'Counter Sales', 'Spot Sales', 'Cash Sales', 'Credit Sales', 'Recovery', 'Expenses', 'Cash Received', 'Total Sales'],
    rows: rows.map((r) => [r.date, amount(r.counter), amount(r.spot), amount(num(r.counter) + num(r.spot_cash)), amount(r.credit), amount(r.recovery), amount(r.expenses), amount(r.received), amount(num(r.counter) + num(r.spot))]),
    build: (rows2) => html`<table class="table"><thead>${tableHead(['Date', ['Counter Sales', 'num'], ['Spot Sales', 'num'], ['Cash Sales', 'num'], ['Credit Sales', 'num'], ['Recovery', 'num'], ['Expenses', 'num'], ['Cash Recv.', 'num'], ['Total Sales', 'num']])}</thead>
      <tbody>${rows2.length ? rows2.map((r) => html`<tr><td>${niceDate(r.date)}</td><td class="num mono">${money(r.counter)}</td>
        <td class="num mono">${money(r.spot)}</td><td class="num mono">${money(num(r.counter) + num(r.spot_cash))}</td>
        <td class="num mono">${money(r.credit)}</td><td class="num mono">${money(r.recovery)}</td><td class="num mono">${money(r.expenses)}</td>
        <td class="num mono">${money(r.received)}</td><td class="num mono"><b>${money(num(r.counter) + num(r.spot))}</b></td></tr>`) : emptyRow(9, 'No sales in this period.')}</tbody>
      <tfoot><tr><td>Total</td><td class="num mono">${money(rows2.reduce((t, r) => t + num(r.counter), 0))}</td>
        <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.spot), 0))}</td>
        <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.counter) + num(r.spot_cash), 0))}</td>
        <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.credit), 0))}</td>
        <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.recovery), 0))}</td>
        <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.expenses), 0))}</td>
        <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.received), 0))}</td>
        <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.counter) + num(r.spot), 0))}</td></tr></tfoot></table>`,
  };
}

function toCsv(head, rows) {
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
  return [head.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
}

export function reportRoutes(app) {
  app.get('/reports', async (c) => {
    const user = c.get('user');
    const type = c.req.query('type') || 'summary';
    const from = c.req.query('from') || shiftDate(todayPK(), -30);
    const to = c.req.query('to') || todayPK();
    const data = await reportData(c.env, type, from, to);
    const label = TYPES.find((t) => t[0] === type)?.[1] || 'Report';

    const tabs = html`<div class="tabs">${TYPES.map(([k, l]) => html`<a href="/reports?type=${k}&from=${from}&to=${to}" class="${k === type ? 'on' : ''}">${l}</a>`)}</div>`;

    const repIcon = { summary: 'reports', product: 'products', salesman: 'truck', customer: 'customers', stock: 'inventory', shortage: 'cash', expense: 'wallet' }[type] || 'reports';
    const today = todayPK();
    return c.html(layout({
      user, active: '/reports', title: 'Reports & Analytics',
      subtitle: 'Sales, recovery, stock, expenses and profit reports',
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions: html`<a class="btn dark" href="/reports/export?type=${type}&from=${from}&to=${to}">${raw(iconSvg('download'))} Export Excel (CSV)</a>
        <button class="btn primary" onclick="window.print()">${raw(iconSvg('receipt'))} Print / PDF</button>`.toString(),
      children: html`<form method="get" action="/reports" class="dp-bar no-print">
          <input type="hidden" name="type" value="${type}" />
          <div class="dp-field">${raw(iconSvg('calendar'))}<input type="date" name="from" value="${from}" aria-label="From date" /></div>
          <span class="dp-sep">→</span>
          <div class="dp-field">${raw(iconSvg('calendar'))}<input type="date" name="to" value="${to}" aria-label="To date" /></div>
          <button class="btn primary sm" type="submit">Apply</button>
          <div class="dp-quick">
            <a class="dp-chip ${from === today && to === today ? 'on' : ''}" href="/reports?type=${type}&from=${today}&to=${today}">Today</a>
            <a class="dp-chip ${from === today.slice(0, 7) + '-01' && to === today ? 'on' : ''}" href="/reports?type=${type}&from=${today.slice(0, 7)}-01&to=${today}">This Month</a>
          </div>
        </form>
        ${tabs}
        <section class="panel purchase-panel">
          <div class="panel-heading"><div class="panel-icon">${raw(iconSvg(repIcon))}</div><div><h2>${label}</h2><p>Period: ${niceDate(from)} to ${niceDate(to)}</p></div></div>
          <div class="table-wrap">${data.build(data.raw || [])}</div>
        </section>
        <div class="help">Period: ${niceDate(from)} to ${niceDate(to)}. CSV opens in Excel. Print gives a clean PDF.</div>`,
    }));
  });

  app.get('/reports/export', async (c) => {
    const type = c.req.query('type') || 'summary';
    const from = c.req.query('from') || shiftDate(todayPK(), -30);
    const to = c.req.query('to') || todayPK();
    const data = await reportData(c.env, type, from, to);
    const csv = toCsv(['Report: ' + type, `From ${from} to ${to}`], []) + '\r\n' + toCsv(data.head, data.rows);
    return c.body('\ufeff' + csv, 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${type}-${from}-to-${to}.csv"`,
    });
  });

  // ---------- API: reports ----------
  app.get('/api/reports', async (c) => {
    const user = c.get('user');
    const type = c.req.query('type') || 'summary';
    const from = c.req.query('from') || shiftDate(todayPK(), -30);
    const to = c.req.query('to') || todayPK();
    const data = await reportData(c.env, type, from, to);
    return c.json({ type, from, to, head: data.head, raw: data.raw });
  });
}
