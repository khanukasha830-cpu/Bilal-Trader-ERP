import { html, raw } from 'hono/html';
import { q, one, run, r2, todayPK, shiftDate, logAction } from '../db.js';
import { num, money, amount, niceDate, customerAging, backWith } from '../lib.js';
import { layout, card, stat, field, badge, tableHead, emptyRow, iconSvg } from '../ui.js';

const TYPES = [
  ['summary', 'Daily Sales Summary'],
  ['product', 'Product-Wise Sales'],
  ['salesman', 'Salesman-Wise Sales & Recovery'],
  ['customer', 'Customer Credit & Recovery'],
  ['stock', 'Stock Issuance & Return'],
  ['shortage', 'Cash Shortage Report'],
  ['leakage', 'Leakage & Company Compensation (0.5%)'],
  ['wastage', 'Wastage, Damage & Batch Fault'],
  ['batchfault', 'Batch Fault & Claims'],
  ['maintenance', 'Vehicle Maintenance Report'],
  ['claims', 'Company Claims Report'],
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

  if (type === 'leakage') {
    // Detail: leakage by van and month (stock_adjustments type='leakage', qty negative)
    const detail = await q(env, `SELECT sa.date, v.number AS van_number, v.id AS van_id,
        p.name AS product_name, sa.qty AS qty, sa.value AS value, sa.notes AS notes
      FROM stock_adjustments sa
      LEFT JOIN vans v ON v.id = sa.loc_id AND sa.loc_type='van'
      LEFT JOIN products p ON p.id = sa.product_id
      WHERE sa.type='leakage' AND sa.date BETWEEN ? AND ?
      ORDER BY sa.date DESC, v.number`, from, to);
    // Monthly totals for reconciliation
    const monthly = await q(env, `SELECT substr(date,1,7) AS month,
        COALESCE(SUM(value),0) AS leak_val,
        COALESCE(SUM(ABS(qty)),0) AS leak_qty
      FROM stock_adjustments WHERE type='leakage' AND date BETWEEN ? AND ?
      GROUP BY substr(date,1,7) ORDER BY month`, from, to);
    // comp received per month
    const reconMap = {};
    const recons = await q(env, `SELECT month, comp_received, notes FROM leakage_reconciliations`);
    for (const r of recons) reconMap[r.month] = r;
    const monthStatusMap = {};
    const monthStatuses = await q(env, `SELECT month, status FROM leakage_months`);
    for (const r of monthStatuses) monthStatusMap[r.month] = r.status;
    // van-level monthly breakdown
    const vanMonthly = await q(env, `SELECT substr(sa.date,1,7) AS month, v.number AS van_number,
        COALESCE(SUM(sa.value),0) AS leak_val, COALESCE(SUM(ABS(sa.qty)),0) AS leak_qty
      FROM stock_adjustments sa LEFT JOIN vans v ON v.id=sa.loc_id AND sa.loc_type='van'
      WHERE sa.type='leakage' AND sa.date BETWEEN ? AND ?
      GROUP BY substr(sa.date,1,7), v.id ORDER BY month, v.number`, from, to);

    const detailRows = vanMonthly.map((r) => {
      const comp = r2(num(r.leak_val) * 0.005);
      return [r.month, r.van_number || '-', amount(r.leak_qty), money(r.leak_val), money(comp), money(r2(num(r.leak_val) - comp))];
    });

    // Reconciliation section HTML
    const reconHtml = monthly.map((m) => {
      const compDue = r2(num(m.leak_val) * 0.005);
      const received = num(reconMap[m.month]?.comp_received || 0);
      const pending = r2(compDue - received);
      const status = received >= compDue && compDue > 0 ? 'ok' : (received > 0 ? 'warn' : 'bad');
      const isClosed = monthStatusMap[m.month] === 'closed';
      return html`<tr>
        <td class="mono">${m.month} ${isClosed ? badge('Closed', 'info') : ''}</td>
        <td class="num mono">${money(m.leak_val)}</td>
        <td class="num mono">${money(compDue)}</td>
        <td><form method="post" action="/reports/leakage/reconcile" style="display:flex;gap:4px;align-items:center">
          <input type="hidden" name="month" value="${m.month}" />
          <input type="number" step="0.01" name="comp_received" value="${received}" style="width:90px;border:1px solid #cbd5e1;border-radius:6px;padding:4px 6px" ${isClosed ? 'readonly' : ''} />
          <button class="btn sm primary" type="submit" ${isClosed ? 'disabled' : ''}>Save</button>
        </form></td>
        <td class="num mono" style="color:${pending > 0 ? 'var(--red)' : 'var(--green)'}">${money(pending)}</td>
        <td>${badge(status === 'ok' ? 'Reconciled' : (received > 0 ? 'Partial' : 'Pending'), status)}</td>
        <td><form method="post" action="/reports/leakage/close-month" style="display:inline">
          <input type="hidden" name="month" value="${m.month}" />
          <input type="hidden" name="action" value="${isClosed ? 'reopen' : 'close'}" />
          <button class="btn sm ${isClosed ? 'dark' : 'primary'}" type="submit">${isClosed ? 'Reopen' : 'Close Month'}</button>
        </form></td>
      </tr>`;
    });

    // Baj fault pending summary
    const bajPending = await q(env, `SELECT v.number AS van_number, p.name AS product_name, COALESCE(SUM(sa.qty),0) AS pending_qty, COALESCE(SUM(sa.value),0) AS pending_value
      FROM stock_adjustments sa
      LEFT JOIN vans v ON v.id=sa.loc_id AND sa.loc_type='van'
      LEFT JOIN products p ON p.id=sa.product_id
      WHERE sa.type IN ('batch_fault','baj_fault')
      GROUP BY sa.loc_id, sa.product_id
      HAVING COALESCE(SUM(sa.qty),0) <> 0
      ORDER BY v.number, p.name`);

    return {
      raw: vanMonthly,
      head: ['Month', 'Van', 'Leakage Qty', 'Leakage Value', 'Comp Due (0.5%)', 'Net Loss'],
      rows: detailRows,
      build: (rows2) => html`
        <table class="table"><thead>${tableHead(['Month', 'Van', ['Leakage Qty', 'num'], ['Leakage Value', 'num'], ['Comp Due (0.5%)', 'num'], ['Net Loss', 'num']])}</thead>
          <tbody>${rows2.length ? rows2.map((r) => { const comp = r2(num(r.leak_val) * 0.005); return html`<tr><td class="mono">${r.month}</td><td>${r.van_number || '-'}</td><td class="num mono">${amount(r.leak_qty)}</td><td class="num mono">${money(r.leak_val)}</td><td class="num mono">${money(comp)}</td><td class="num mono">${money(r2(num(r.leak_val) - comp))}</td></tr>`; }) : emptyRow(6, 'No leakage entries in this period.')}</tbody>
          <tfoot><tr><td colspan="2">Total</td><td class="num mono">${amount(rows2.reduce((t, r) => t + num(r.leak_qty), 0))}</td>
            <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.leak_val), 0))}</td>
            <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.leak_val) * 0.005, 0))}</td>
            <td class="num mono">${money(rows2.reduce((t, r) => t + num(r.leak_val) * 0.995, 0))}</td></tr></tfoot>
        </table>
        <h3 style="margin:18px 0 8px">Monthly Reconciliation (0.5% Company Compensation)</h3>
        <div class="table-wrap"><table class="table"><thead>${tableHead(['Month', ['Leakage Value', 'num'], ['Comp Due (0.5%)', 'num'], ['Comp Received', 'num'], ['Pending', 'num'], 'Status', 'Action'])}</thead>
          <tbody>${monthly.length ? reconHtml : emptyRow(7, 'No leakage entries in this period.')}</tbody>
        </table></div>
        ${(() => {
          const totalLeak = r2(monthly.reduce((t, m) => t + num(m.leak_val), 0));
          const totalDue = r2(monthly.reduce((t, m) => t + num(m.leak_val) * 0.005, 0));
          const totalReceived = r2(monthly.reduce((t, m) => t + num(reconMap[m.month]?.comp_received || 0), 0));
          const profit = r2(totalReceived - totalDue);
          return html`<div style="margin-top:12px;max-width:480px;border:1px solid var(--line);border-radius:14px;background:#fffdfd;padding:12px 16px">
            <div style="display:flex;justify-content:space-between;gap:16px;font-size:13px;padding:5px 0"><span style="color:var(--muted)">Total Leakage</span><b>${money(totalLeak)}</b></div>
            <div style="display:flex;justify-content:space-between;gap:16px;font-size:13px;padding:5px 0"><span style="color:var(--muted)">Total Comp Due (0.5%)</span><b>${money(totalDue)}</b></div>
            <div style="display:flex;justify-content:space-between;gap:16px;font-size:13px;padding:5px 0"><span style="color:var(--muted)">Total Comp Received</span><b>${money(totalReceived)}</b></div>
            <div style="display:flex;justify-content:space-between;gap:16px;font-size:13px;padding:8px 0 2px;margin-top:4px;border-top:2px solid var(--ink)"><b>Leakage Compensation Profit / (Loss)</b><b style="color:${profit >= 0 ? 'var(--green)' : 'var(--red)'};white-space:nowrap">${money(profit)}</b></div>
          </div>`;
        })()}
        <h3 style="margin:18px 0 8px">Batch Fault Pending (Company Replacement)</h3>
        <div class="table-wrap"><table class="table"><thead>${tableHead(['Van', 'Product', ['Pending Qty', 'num'], ['Pending Value', 'num']])}</thead>
          <tbody>${bajPending.length ? bajPending.map((r) => html`<tr><td>${r.van_number || '-'}</td><td>${r.product_name}</td><td class="num mono">${amount(r.pending_qty)}</td><td class="num mono">${money(r.pending_value)}</td></tr>`) : emptyRow(4, 'No baj fault pending.')}</tbody>
        </table></div>
        <div class="help">Leakage reduces floor stock. Company compensates 0.5% per month (only that month). Baj fault = defective bottles from company, pending until replaced (no stock change).</div>`,
    };
  }

  if (type === 'wastage') {
    const dmgRows = await q(env, `SELECT sa.date, v.number AS van_number, p.name AS product_name, sa.type AS adj_type,
        sa.qty AS qty, sa.value AS value, sa.notes AS notes
      FROM stock_adjustments sa
      LEFT JOIN vans v ON v.id = sa.loc_id AND sa.loc_type='van'
      LEFT JOIN products p ON p.id = sa.product_id
      WHERE sa.type IN ('damage','wastage') AND sa.date BETWEEN ? AND ?
      ORDER BY sa.date DESC`, from, to);
    const batchPending = await q(env, `SELECT v.number AS van_number, p.name AS product_name, COALESCE(SUM(sa.qty),0) AS pending_qty, COALESCE(SUM(sa.value),0) AS pending_value
      FROM stock_adjustments sa
      LEFT JOIN vans v ON v.id = sa.loc_id AND sa.loc_type='van'
      LEFT JOIN products p ON p.id = sa.product_id
      WHERE sa.type IN ('batch_fault','baj_fault')
      GROUP BY sa.loc_id, sa.product_id
      HAVING COALESCE(SUM(sa.qty),0) <> 0
      ORDER BY v.number, p.name`);
    const rows = dmgRows.map((r) => [r.date, r.van_number || '-', r.product_name, r.adj_type, amount(r.qty), money(r.value), r.notes || '-']);
    const totalVal = r2(dmgRows.reduce((t, r) => t + num(r.value), 0));
    const totalQty = r2(dmgRows.reduce((t, r) => t + Math.abs(num(r.qty)), 0));
    return {
      raw: dmgRows,
      head: ['Date', 'Van', 'Product', 'Type', 'Qty', 'Value', 'Notes'],
      rows,
      build: (rows2) => html`
        <table class="table"><thead>${tableHead(['Date', 'Van', 'Product', 'Type', ['Qty', 'num'], ['Value', 'num'], 'Notes'])}</thead>
          <tbody>${rows2.length ? rows2.map((r) => html`<tr><td>${niceDate(r.date)}</td><td>${r.van_number || '-'}</td><td>${r.product_name}</td>
            <td>${badge(r.adj_type, 'bad')}</td><td class="num mono">${amount(r.qty)}</td><td class="num mono">${money(r.value)}</td><td class="small muted">${r.notes || '-'}</td></tr>`) : emptyRow(7, 'No wastage/damage entries in this period.')}</tbody>
          <tfoot><tr><td colspan="4">Total</td><td class="num mono">${amount(totalQty)}</td><td class="num mono">${money(totalVal)}</td><td></td></tr></tfoot>
        </table>
        <h3 style="margin:18px 0 8px">Batch Fault Pending (Company Replacement)</h3>
        <div class="table-wrap"><table class="table"><thead>${tableHead(['Van', 'Product', ['Pending Qty', 'num'], ['Pending Value', 'num']])}</thead>
          <tbody>${batchPending.length ? batchPending.map((r) => html`<tr><td>${r.van_number || '-'}</td><td>${r.product_name}</td><td class="num mono">${amount(r.pending_qty)}</td><td class="num mono">${money(r.pending_value)}</td></tr>`) : emptyRow(4, 'No batch fault pending.')}</tbody>
        </table></div>
        <div class="help">Wastage and damage reduce stock. Batch fault = defective bottles from company; pending until replaced, no stock change.</div>`,
    };
  }

  if (type === 'batchfault') {
    const faultyRows = await q(env, `SELECT sf.created_at, st.date AS settle_date, v.number AS van_number, p.name AS product_name, b.batch_number, b.expiry_date, sf.qty, sf.value
      FROM settlement_faulty sf
      JOIN settlements st ON st.id = sf.settlement_id
      LEFT JOIN vans v ON v.id = st.van_id
      JOIN products p ON p.id = sf.product_id
      LEFT JOIN batches b ON b.id = sf.batch_id
      WHERE st.date BETWEEN ? AND ?
      ORDER BY st.date DESC`, from, to);
    const returnRows = await q(env, `SELECT pr.date, s.name AS supplier_name, p.name AS product_name, b.batch_number, b.expiry_date, pr.qty, pr.amount, pr.reason, pr.status
      FROM purchase_returns pr
      LEFT JOIN suppliers s ON s.id = pr.supplier_id
      JOIN products p ON p.id = pr.product_id
      LEFT JOIN batches b ON b.id = pr.batch_id
      WHERE pr.date BETWEEN ? AND ?
      ORDER BY pr.date DESC`, from, to);
    const batchFaultPending = await q(env, `SELECT v.number AS van_number, p.name AS product_name, b.batch_number, COALESCE(SUM(sa.qty),0) AS pending_qty, COALESCE(SUM(sa.value),0) AS pending_value
      FROM stock_adjustments sa
      LEFT JOIN vans v ON v.id = sa.loc_id AND sa.loc_type='van'
      JOIN products p ON p.id = sa.product_id
      LEFT JOIN batches b ON b.id = sa.batch_id
      WHERE sa.type IN ('batch_fault','baj_fault')
      GROUP BY sa.loc_id, sa.product_id, sa.batch_id
      HAVING COALESCE(SUM(sa.qty),0) <> 0
      ORDER BY v.number, p.name`);
    const totalFaultyQty = r2(faultyRows.reduce((t, r) => t + num(r.qty), 0));
    const totalFaultyVal = r2(faultyRows.reduce((t, r) => t + num(r.value), 0));
    const totalReturnQty = r2(returnRows.reduce((t, r) => t + num(r.qty), 0));
    const totalReturnVal = r2(returnRows.reduce((t, r) => t + num(r.amount), 0));
    return {
      raw: faultyRows,
      head: ['Date', 'Van', 'Product', 'Batch', 'Qty', 'Value'],
      rows: faultyRows.map((r) => [r.settle_date, r.van_number || '-', r.product_name, r.batch_number || '-', amount(r.qty), money(r.value)]),
      build: (rows2) => html`
        <h3 style="margin:0 0 8px">Faulty Bottles Returned on Settlement (Pending Company Replacement)</h3>
        <div class="table-wrap"><table class="table"><thead>${tableHead(['Date', 'Van', 'Product', 'Batch', ['Qty', 'num'], ['Value', 'num']])}</thead>
          <tbody>${faultyRows.length ? faultyRows.map((r) => html`<tr><td>${niceDate(r.settle_date)}</td><td>${r.van_number || '-'}</td><td>${r.product_name}</td><td class="mono">${r.batch_number || '-'}</td><td class="num mono">${amount(r.qty)}</td><td class="num mono">${money(r.value)}</td></tr>`) : emptyRow(6, 'No faulty returns in this period.')}</tbody>
          <tfoot><tr><td colspan="4">Total</td><td class="num mono">${amount(totalFaultyQty)}</td><td class="num mono">${money(totalFaultyVal)}</td></tr></tfoot>
        </table></div>
        <h3 style="margin:18px 0 8px">Purchase Returns to Manufacturer</h3>
        <div class="table-wrap"><table class="table"><thead>${tableHead(['Date', 'Supplier', 'Product', 'Batch', ['Qty', 'num'], ['Amount', 'num'], 'Reason', 'Status'])}</thead>
          <tbody>${returnRows.length ? returnRows.map((r) => html`<tr><td>${niceDate(r.date)}</td><td>${r.supplier_name || '-'}</td><td>${r.product_name}</td><td class="mono">${r.batch_number || '-'}</td><td class="num mono">${amount(r.qty)}</td><td class="num mono">${money(r.amount)}</td><td class="small muted">${r.reason || '-'}</td><td>${badge(r.status || 'pending', r.status === 'settled' ? 'ok' : 'warn')}</td></tr>`) : emptyRow(8, 'No purchase returns in this period.')}</tbody>
          <tfoot><tr><td colspan="4">Total</td><td class="num mono">${amount(totalReturnQty)}</td><td class="num mono">${money(totalReturnVal)}</td><td></td><td></td></tr></tfoot>
        </table></div>
        <h3 style="margin:18px 0 8px">Batch Fault Pending (Company Replacement)</h3>
        <div class="table-wrap"><table class="table"><thead>${tableHead(['Van', 'Product', 'Batch', ['Pending Qty', 'num'], ['Pending Value', 'num']])}</thead>
          <tbody>${batchFaultPending.length ? batchFaultPending.map((r) => html`<tr><td>${r.van_number || '-'}</td><td>${r.product_name}</td><td class="mono">${r.batch_number || '-'}</td><td class="num mono">${amount(r.pending_qty)}</td><td class="num mono">${money(r.pending_value)}</td></tr>`) : emptyRow(5, 'No batch fault pending.')}</tbody>
        </table></div>
        <div class="help">Faulty bottles returned on settlement are deducted from van stock and pending company replacement/claim. Purchase returns remove stock from warehouse. Batch fault = defective bottles received from company, pending until replaced (no stock change).</div>`,
    };
  }

  if (type === 'maintenance') {
    const mRows = await q(env, `SELECT m.date, v.number AS van_number, m.category, m.mode, m.amount, m.notes
      FROM vehicle_maintenance m LEFT JOIN vans v ON v.id=m.van_id
      WHERE m.date BETWEEN ? AND ? ORDER BY m.date DESC, m.id DESC`, from, to);
    const total = r2(mRows.reduce((t, r) => t + num(r.amount), 0));
    return {
      raw: mRows,
      head: ['Date', 'Van', 'Category', 'Mode', 'Notes', 'Amount'],
      rows: mRows.map((r) => [r.date, r.van_number || '-', r.category || '-', r.mode || 'cash', r.notes || '-', amount(r.amount)]),
      build: (rows2) => html`<table class="table"><thead>${tableHead(['Date', 'Van', 'Category', 'Mode', 'Notes', ['Amount', 'num']])}</thead>
        <tbody>${rows2.length ? rows2.map((r) => html`<tr><td>${niceDate(r.date)}</td><td><b>${r.van_number || '-'}</b></td><td>${r.category || '-'}</td><td>${r.mode || 'cash'}</td><td class="small muted">${r.notes || '-'}</td><td class="num mono">${money(r.amount)}</td></tr>`) : emptyRow(6, 'No maintenance entries in this period.')}</tbody>
        <tfoot><tr><td colspan="5">Total Maintenance</td><td class="num mono">${money(total)}</td></tr></tfoot></table>`,
    };
  }

  if (type === 'claims') {
    const cRows = await q(env, `SELECT cl.date, s.name AS supplier_name, cl.claim_type, cl.amount, cl.settled_amount, cl.status, cl.notes
      FROM claims cl LEFT JOIN suppliers s ON s.id=cl.supplier_id
      WHERE cl.date BETWEEN ? AND ? ORDER BY cl.date DESC, cl.id DESC`, from, to);
    const claimed = r2(cRows.reduce((t, r) => t + num(r.amount), 0));
    const settled = r2(cRows.reduce((t, r) => t + num(r.settled_amount), 0));
    return {
      raw: cRows,
      head: ['Date', 'Supplier', 'Type', 'Claimed', 'Settled', 'Status', 'Notes'],
      rows: cRows.map((r) => [r.date, r.supplier_name || '-', r.claim_type || '-', amount(r.amount), amount(r.settled_amount), r.status, r.notes || '-']),
      build: (rows2) => html`<table class="table"><thead>${tableHead(['Date', 'Supplier', 'Type', ['Claimed', 'num'], ['Settled', 'num'], 'Status', 'Notes'])}</thead>
        <tbody>${rows2.length ? rows2.map((r) => html`<tr><td>${niceDate(r.date)}</td><td><b>${r.supplier_name || '-'}</b></td><td>${r.claim_type || '-'}</td><td class="num mono">${money(r.amount)}</td><td class="num mono">${money(r.settled_amount)}</td><td>${badge(r.status, r.status === 'settled' ? 'ok' : 'warn')}</td><td class="small muted">${r.notes || '-'}</td></tr>`) : emptyRow(7, 'No claims in this period.')}</tbody>
        <tfoot><tr><td colspan="3">Totals</td><td class="num mono">${money(claimed)}</td><td class="num mono">${money(settled)}</td><td colspan="2"></td></tr></tfoot></table>`,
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

    const repIcon = { summary: 'reports', product: 'products', salesman: 'truck', customer: 'customers', stock: 'inventory', shortage: 'cash', expense: 'wallet', leakage: 'recovery', wastage: 'recovery', maintenance: 'vans', claims: 'recovery' }[type] || 'reports';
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

  app.post('/reports/leakage/reconcile', async (c) => {
    const user = c.get('user');
    const b = await c.req.parseBody();
    const month = String(b.month || '').trim();
    const comp = r2(num(b.comp_received));
    if (!month) return backWith(c, '/reports?type=leakage', 'err', 'Month required.');
    const existing = await one(c.env, 'SELECT id FROM leakage_reconciliations WHERE month = ?', month);
    if (existing) {
      await run(c.env, 'UPDATE leakage_reconciliations SET comp_received=?, reconciled_by=?, reconciled_at=?, notes=? WHERE month=?', comp, user.id, new Date().toISOString(), b.notes || '', month);
    } else {
      await run(c.env, 'INSERT INTO leakage_reconciliations (month, comp_received, reconciled_by, reconciled_at, notes) VALUES (?,?,?,?,?)', month, comp, user.id, new Date().toISOString(), b.notes || '');
    }
    await logAction(c.env, user.id, user.username, 'leakage.reconcile', `${month} comp ${comp}`);
    return backWith(c, `/reports?type=leakage&from=${month}-01&to=${month}-31`, 'ok', `Reconciliation saved for ${month}.`);
  });

  app.post('/reports/leakage/close-month', async (c) => {
    const user = c.get('user');
    const b = await c.req.parseBody();
    const month = String(b.month || '').trim();
    const action = String(b.action || 'close');
    if (!month) return backWith(c, '/reports?type=leakage', 'err', 'Month required.');
    const status = action === 'reopen' ? 'open' : 'closed';
    const existing = await one(c.env, 'SELECT month FROM leakage_months WHERE month = ?', month);
    if (existing) {
      await run(c.env, 'UPDATE leakage_months SET status=?, closed_at=?, closed_by=? WHERE month=?', status, status === 'closed' ? new Date().toISOString() : null, status === 'closed' ? user.id : null, month);
    } else {
      await run(c.env, 'INSERT INTO leakage_months (month, status, closed_at, closed_by) VALUES (?,?,?,?)', month, status, status === 'closed' ? new Date().toISOString() : null, status === 'closed' ? user.id : null);
    }
    await logAction(c.env, user.id, user.username, `leakage.month.${status}`, month);
    return backWith(c, `/reports?type=leakage&from=${month}-01&to=${month}-31`, 'ok', `Month ${month} ${status}.`);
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
