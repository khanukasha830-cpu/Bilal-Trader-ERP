import { html, raw } from 'hono/html';
import { q, one, run, r2, postJournal, logAction, todayPK } from '../db.js';
import { num, money, amount, niceDate, customerAging, ageBuckets, backWith } from '../lib.js';
import { layout, card, stat, field, selectField, badge, tableHead, emptyRow, moneyCell, flowBar } from '../ui.js';

const WRITE = ['admin', 'manager', 'accountant'];
const guard = (c, roles = WRITE) => (roles.includes(c.get('user').role) ? null : c.text('You do not have permission for this action.', 403));

const TABS = [['chart', 'Chart of Accounts'], ['vouchers', 'Vouchers & Expenses'], ['ledger', 'General Ledger'], ['trial', 'Trial Balance'], ['pnl', 'Profit & Loss'], ['bs', 'Balance Sheet']];

async function accountBalances(env, from, to) {
  return await q(env, `SELECT a.code, a.name, a.type,
      COALESCE(SUM(jl.debit),0) AS debit, COALESCE(SUM(jl.credit),0) AS credit
    FROM accounts a LEFT JOIN journal_lines jl ON jl.account_code = a.code AND jl.date BETWEEN ? AND ?
    GROUP BY a.code ORDER BY a.code`, from, to);
}

export function financeRoutes(app) {
  // ---------------- CREDIT & RECOVERY ----------------
  app.get('/recovery', async (c) => {
    const user = c.get('user');
    const search = String(c.req.query('q') || '').trim();
    const customers = await q(c.env, `SELECT cu.*, r.name AS route_name,
        COALESCE((SELECT SUM(jl.debit-jl.credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) AS balance
      FROM customers cu LEFT JOIN routes r ON r.id=cu.route_id
      ${search ? 'WHERE cu.name LIKE ? OR cu.code LIKE ?' : ''} ORDER BY balance DESC`,
      ...(search ? [`%${search}%`, `%${search}%`] : []));

    const rows = [];
    for (const cu of customers) {
      const bal = num(cu.balance);
      if (bal <= 0.009) continue;
      const ag = await customerAging(c.env, cu.id);
      rows.push({ ...cu, ag });
    }
    const total = r2(rows.reduce((t, r) => t + num(r.balance), 0));
    const buckets = rows.reduce((acc, r) => ({
      current: acc.current + r.ag.current, d30: acc.d30 + r.ag.d30, d60: acc.d60 + r.ag.d60, d90: acc.d90 + r.ag.d90, old: acc.old + r.ag.old,
    }), { current: 0, d30: 0, d60: 0, d90: 0, old: 0 });

    const receipts = await q(c.env, `SELECT p.*, cu.name FROM payments p JOIN customers cu ON cu.id=p.customer_id ORDER BY p.id DESC LIMIT 12`);
    const customerOptions = customers.map((cu) => [cu.id, `${cu.name} (${money(cu.balance)})`]);

    const table = html`<table class="table"><thead>${tableHead(['Code', 'Customer', 'Route', ['Outstanding', 'num'], ['0-30', 'num'], ['31-60', 'num'], ['61-90', 'num'], ['180+', 'num'], 'Risk', ''])}</thead>
      <tbody>${rows.length ? rows.map((r) => html`<tr>
        <td class="mono">${r.code}</td><td><a href="/customers/${r.id}"><b>${r.name}</b></a></td><td class="small">${r.route_name || '-'}</td>
        <td class="num mono strong">${money(r.balance)}</td>
        <td class="num mono">${amount(r.ag.current)}</td><td class="num mono">${amount(r.ag.d30 + r.ag.d60)}</td>
        <td class="num mono">${amount(r.ag.d90)}</td><td class="num mono">${amount(r.ag.old)}</td>
        <td>${num(r.ag.old) > 0 ? badge('High', 'bad') : num(r.ag.d90) > 0 ? badge('Medium', 'warn') : badge('Normal', 'ok')}</td>
        <td><a class="btn sm" href="/customers/${r.id}">Recover</a></td></tr>`) : emptyRow(9, 'No outstanding balances.')}</tbody>
        <tfoot><tr><td colspan="3">Total Market Outstanding</td><td class="num mono">${money(total)}</td>
          <td class="num mono">${amount(buckets.current)}</td><td class="num mono">${amount(buckets.d30 + buckets.d60)}</td>
          <td class="num mono">${amount(buckets.d90)}</td><td class="num mono">${amount(buckets.old)}</td><td colspan="2"></td></tr></tfoot></table>`;

    return c.html(layout({
      user, active: '/recovery', title: 'Credit & Recovery Management',
      subtitle: 'Customer-wise credit sales, recovery, receipts and aging',
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions: html`<form method="get" action="/recovery" class="rowline"><input name="q" value="${search}" placeholder="Search customer name or code" class="input" /><button class="btn" type="submit">Search</button>${search ? html`<a class="btn" href="/recovery">Clear</a>` : ''}</form>`.toString(),
      children: html`
        ${flowBar('/recovery')}
        <div class="grid g4" style="margin-bottom:16px">
          ${stat('Total Receivable', money(total), `${rows.length} parties`, 'red')}
          ${stat('Over 90 Days', money(buckets.d90 + buckets.old), 'Aging risk', 'blue')}
          ${stat('Recovered Today', money((await one(c.env, `SELECT COALESCE(SUM(amount),0) v FROM payments WHERE date = ?`, todayPK()))?.v || 0), 'Counter receipts', 'green')}
          ${stat('Average Outstanding', money(rows.length ? total / rows.length : 0), 'Per party', '')}
        </div>
        <div class="grid g23">
          ${card('Outstanding & Aging Report', table, { tight: true })}
          <div class="grid">
            ${card('Record Recovery', html`<form method="post" action="/recovery/payment">
              <div class="grid">
                ${selectField('Customer', 'customer_id', customerOptions, { blank: 'Select party', required: true })}
                ${field('Date', 'date', { type: 'date', value: todayPK(), required: true })}
                ${field('Recovery Amount', 'amount', { type: 'number', step: '0.01', required: true })}
                ${selectField('Mode', 'mode', [['cash', 'Cash'], ['bank', 'Bank / Online']], { selected: 'cash' })}
                ${field('Reference', 'ref', { placeholder: 'Receipt no' })}
              </div>
              <div class="formfoot"><button class="btn primary" type="submit">Generate Receipt</button></div></form>`, { hint: 'Partial and full recovery allowed' })}
            ${card('Recent Receipts', html`<table class="table"><thead>${tableHead(['#', 'Customer', ['Amount', 'num'], ''])}</thead>
              <tbody>${receipts.length ? receipts.map((r) => html`<tr><td class="small muted">R-${r.id}</td><td>${r.name}</td>
                <td class="num mono">${money(r.amount)}</td><td><a class="btn sm" href="/recovery/receipt/${r.id}">Print</a></td></tr>`) : emptyRow(4)}</tbody></table>`, { tight: true })}
          </div>
        </div>`,
    }));
  });

  app.post('/recovery/payment', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const cid = num(b.customer_id);
    const amt = r2(num(b.amount));
    if (!cid || amt <= 0) return backWith(c, '/recovery', 'err', 'Select a customer and enter a valid amount.');
    const bal = await one(c.env, `SELECT COALESCE(SUM(debit-credit),0) AS bal FROM journal_lines WHERE account_code='1100' AND party_type='customer' AND party_id=?`, cid);
    if (amt > num(bal?.bal) + 0.01) return backWith(c, '/recovery', 'err', `Amount is more than outstanding (${money(bal?.bal || 0)}).`);
    const date = String(b.date || todayPK());
    if (c.get('user').role !== 'admin' && date < todayPK()) return backWith(c, '/recovery', 'err', 'Only Admin can backdate entries.');
    const mode = b.mode === 'bank' ? 'bank' : 'cash';
    const companyId = c.get('companyId') || 1;
    const payId = (await run(c.env, 'INSERT INTO payments (company_id, date, customer_id, amount, mode, ref, notes, source, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      companyId, date, cid, amt, mode, b.ref || '', 'Recovery receipt', 'recovery', c.get('user').id, new Date().toISOString())).meta.last_row_id;
    await postJournal(c.env, {
      date, refType: 'receipt', refId: payId, narration: `Recovery receipt R-${payId}`,
      lines: [{ account: mode === 'bank' ? '1010' : '1000', debit: amt },
        { account: '1100', partyType: 'customer', partyId: cid, credit: amt }], userId: c.get('user').id,
    });
    await logAction(c.env, c.get('user').id, c.get('user').username, 'recovery.receipt', `R-${payId} ${money(amt)}`);
    return backWith(c, '/recovery', 'ok', `Receipt R-${payId} created for ${money(amt)}.`);
  });

  app.get('/recovery/receipt/:id', async (c) => {
    const user = c.get('user');
    const id = num(c.req.param('id'));
    const p = await one(c.env, `SELECT p.*, cu.name, cu.code, cu.phone FROM payments p JOIN customers cu ON cu.id=p.customer_id WHERE p.id=?`, id);
    if (!p) return c.notFound();
    const bal = await one(c.env, `SELECT COALESCE(SUM(debit-credit),0) AS bal FROM journal_lines WHERE account_code='1100' AND party_type='customer' AND party_id=?`, p.customer_id);
    return c.html(layout({
      user, active: '/recovery', title: 'Recovery Receipt', subtitle: `R-${p.id}`,
      actions: html`<button class="btn" onclick="window.print()">Print Receipt</button><a class="btn primary" href="/recovery">← Recovery</a>`.toString(),
      children: html`<div class="sheet">
        <div class="shead"><div><div class="brandline">Bilal Trader Distribution</div><h2>Payment Receipt</h2><div class="small muted">Credit &amp; Recovery</div></div>
          <div style="text-align:right"><b>R-${String(p.id).padStart(4, '0')}</b><div class="small muted">${niceDate(p.date)}</div></div></div>
        <div class="kv"><div><span>Customer</span><b>${p.name}</b></div><div><span>Code</span><b>${p.code}</b></div>
          <div><span>Mode</span><b>${p.mode}</b></div><div><span>Reference</span><b>${p.ref || '-'}</b></div></div>
        <div class="kv" style="grid-template-columns:1fr"><div><span>Amount Received</span><b style="font-size:18px">${money(p.amount)}</b></div>
          <div><span>Remaining Outstanding</span><b>${money(bal?.bal || 0)}</b></div></div>
        <div class="small muted">Received with thanks against outstanding balance. This receipt is computer generated.</div>
        <div class="signrow"><div>Customer</div><div>Cashier</div></div>
      </div>`,
    }));
  });

  // ---------------- ACCOUNTS & FINANCE ----------------
  app.get('/accounts', async (c) => {
    const user = c.get('user');
    const tab = c.req.query('tab') || 'chart';
    const from = c.req.query('from') || '2000-01-01';
    const to = c.req.query('to') || '2099-12-31';
    const balances = await accountBalances(c.env, from, to);
    const accounts = await q(c.env, 'SELECT * FROM accounts ORDER BY code');
    const accountOptions = accounts.map((a) => [a.code, `${a.code} · ${a.name}`]);

    const cashBal = r2(balances.filter((b) => b.code === '1000').reduce((t, b) => t + num(b.debit) - num(b.credit), 0));
    const bankBal = r2(balances.filter((b) => b.code === '1010').reduce((t, b) => t + num(b.debit) - num(b.credit), 0));
    const income = r2(balances.filter((b) => b.type === 'income').reduce((t, b) => t + num(b.credit) - num(b.debit), 0));
    const expense = r2(balances.filter((b) => b.type === 'expense').reduce((t, b) => t + num(b.debit) - num(b.credit), 0));
    const profit = r2(income - expense);

    const tabLink = (key, label) => html`<a href="/accounts?tab=${key}" class="${tab === key ? 'on' : ''}">${label}</a>`;

    const chartTable = html`<table class="table"><thead>${tableHead(['Code', 'Account Name', 'Type', ['Debit', 'num'], ['Credit', 'num'], ['Balance', 'num']])}</thead>
      <tbody>${balances.map((b) => {
        const bal = ['asset', 'expense'].includes(b.type) ? num(b.debit) - num(b.credit) : num(b.credit) - num(b.debit);
        return html`<tr><td class="mono">${b.code}</td><td>${b.name}</td><td>${badge(b.type, b.type === 'asset' ? 'info' : b.type === 'liability' ? 'warn' : b.type === 'income' ? 'ok' : 'mute')}</td>
          <td class="num mono">${amount(b.debit)}</td><td class="num mono">${amount(b.credit)}</td><td class="num mono"><b>${amount(bal)}</b></td></tr>`;
      })}</tbody></table>`;

    const voucherForm = html`<div class="grid g2">
      <form method="post" action="/accounts/voucher">
        <input type="hidden" name="kind" value="receipt" />
        <h4 style="margin-bottom:8px">Cash / Bank Receipt</h4>
        <div class="formgrid">
          ${field('Date', 'date', { type: 'date', value: todayPK(), required: true })}
          ${field('Amount', 'amount', { type: 'number', step: '0.01', required: true })}
          ${selectField('Received In', 'mode', [['cash', 'Cash'], ['bank', 'Bank']], { selected: 'cash' })}
          ${selectField('Income Account', 'credit_account', [['4020', '4020 · Other Income'], ['3000', '3000 · Capital Introduction'], ['2000', '2000 · Supplier Refund']], { selected: '4020' })}
          ${field('Narration', 'narration', { placeholder: 'Purpose of receipt' })}
        </div>
        <div class="formfoot"><button class="btn primary" type="submit">Post Receipt</button></div>
      </form>
      <form method="post" action="/accounts/voucher">
        <input type="hidden" name="kind" value="payment" />
        <h4 style="margin-bottom:8px">Cash / Bank Payment / Expense</h4>
        <div class="formgrid">
          ${field('Date', 'date', { type: 'date', value: todayPK(), required: true })}
          ${field('Amount', 'amount', { type: 'number', step: '0.01', required: true })}
          ${selectField('Paid From', 'mode', [['cash', 'Cash'], ['bank', 'Bank']], { selected: 'cash' })}
          ${selectField('Expense Account', 'debit_account', [['6000', '6000 · Fuel Expense'], ['6010', '6010 · Other Expenses'], ['6030', '6030 · Damage & Stock Loss'], ['2000', '2000 · Supplier Payment']], { selected: '6010' })}
          ${field('Narration', 'narration', { placeholder: 'Fuel, rent, utilities...' })}
        </div>
        <div class="formfoot"><button class="btn dark" type="submit">Post Payment</button></div>
      </form>
    </div>`;

    const journals = await q(c.env, `SELECT j.*, (SELECT COALESCE(SUM(debit),0) FROM journal_lines l WHERE l.journal_id=j.id) AS amount,
        (SELECT COUNT(*) FROM journal_lines l WHERE l.journal_id=j.id) AS lines,
        (SELECT GROUP_CONCAT(account_code, ', ') FROM journal_lines l WHERE l.journal_id=j.id) AS codes
      FROM journal j ORDER BY j.date DESC, j.id DESC LIMIT 40`);
    const journalTable = html`<table class="table"><thead>${tableHead(['Date', 'Reference', 'Narration', 'Accounts', ['Lines', 'num'], ['Amount', 'num']])}</thead>
      <tbody>${journals.map((j) => html`<tr><td>${niceDate(j.date)}</td><td class="mono small">${j.ref_type || '-'} ${j.ref_id ? '#' + j.ref_id : ''}</td>
        <td>${j.narration}</td><td class="small muted mono">${j.codes}</td><td class="num">${j.lines}</td><td class="num mono">${money(j.amount)}</td></tr>`)}</tbody></table>`;

    const glCode = c.req.query('code') || '1000';
    const glLines = await q(c.env, `SELECT jl.*, j.narration, j.ref_type, j.ref_id FROM journal_lines jl JOIN journal j ON j.id=jl.journal_id
      WHERE jl.account_code=? ORDER BY jl.date DESC, jl.id DESC LIMIT 200`, glCode);
    const glTable = html`<div class="rowline" style="margin-bottom:12px">
        <form method="get" action="/accounts" class="rowline"><input type="hidden" name="tab" value="ledger" />
        <select name="code" style="border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font-size:12.5px">${accounts.map((a) => html`<option value="${a.code}" ${a.code === glCode ? raw('selected') : ''}>${a.code} · ${a.name}</option>`)}</select>
        <button class="btn dark" type="submit">Open Ledger</button></form></div>
      <table class="table"><thead>${tableHead(['Date', 'Narration', 'Party', ['Debit', 'num'], ['Credit', 'num']])}</thead>
      <tbody>${glLines.length ? glLines.map((l) => html`<tr><td>${niceDate(l.date)}</td><td>${l.narration}</td>
        <td class="small muted">${l.party_type ? l.party_type + ' #' + l.party_id : '-'}</td>
        <td class="num mono">${l.debit ? amount(l.debit) : '-'}</td><td class="num mono">${l.credit ? amount(l.credit) : '-'}</td></tr>`) : emptyRow(5)}</tbody>
      <tfoot><tr><td colspan="3">Balance</td><td class="num mono">${money(glLines.reduce((t, l) => t + num(l.debit), 0))}</td>
        <td class="num mono">${money(glLines.reduce((t, l) => t + num(l.credit), 0))}</td></tr></tfoot></table>`;

    const tb = balances.filter((b) => num(b.debit) || num(b.credit));
    const trialTable = html`<table class="table"><thead>${tableHead(['Code', 'Account', ['Debit', 'num'], ['Credit', 'num']])}</thead>
      <tbody>${tb.map((b) => html`<tr><td class="mono">${b.code}</td><td>${b.name}</td><td class="num mono">${b.debit ? amount(b.debit) : '-'}</td>
        <td class="num mono">${b.credit ? amount(b.credit) : '-'}</td></tr>`)}</tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="num mono">${money(tb.reduce((t, b) => t + num(b.debit), 0))}</td>
        <td class="num mono">${money(tb.reduce((t, b) => t + num(b.credit), 0))}</td></tr></tfoot></table>`;

    const pnlTable = html`<table class="table">
      <thead>${tableHead(['Account', ['Amount', 'num']])}</thead>
      <tbody>
        <tr><td colspan="2" class="strong">Income</td></tr>
        ${balances.filter((b) => b.type === 'income').map((b) => html`<tr><td>${b.code} · ${b.name}</td><td class="num mono">${money(num(b.credit) - num(b.debit))}</td></tr>`)}
        <tr><td class="strong">Total Income</td><td class="num mono strong">${money(income)}</td></tr>
        <tr><td colspan="2" class="strong">Expenses</td></tr>
        ${balances.filter((b) => b.type === 'expense').map((b) => html`<tr><td>${b.code} · ${b.name}</td><td class="num mono">${money(num(b.debit) - num(b.credit))}</td></tr>`)}
        <tr><td class="strong">Total Expenses</td><td class="num mono strong">${money(expense)}</td></tr>
      </tbody>
      <tfoot><tr><td>Net Profit</td><td class="num mono">${money(profit)}</td></tr></tfoot></table>`;

    const assetRows = balances.filter((b) => b.type === 'asset').map((b) => ({ ...b, bal: num(b.debit) - num(b.credit) })).filter((b) => b.bal !== 0);
    const liabRows = balances.filter((b) => b.type === 'liability').map((b) => ({ ...b, bal: num(b.credit) - num(b.debit) })).filter((b) => b.bal !== 0);
    const equityRows = balances.filter((b) => b.type === 'equity').map((b) => ({ ...b, bal: num(b.credit) - num(b.debit) })).filter((b) => b.bal !== 0);
    const totalAssets = r2(assetRows.reduce((t, b) => t + b.bal, 0));
    const totalLiab = r2(liabRows.reduce((t, b) => t + b.bal, 0));
    const totalEquity = r2(equityRows.reduce((t, b) => t + b.bal, 0) + profit);
    const bsTable = html`<div class="grid g2">
      <table class="table"><thead>${tableHead(['Assets', ['Amount', 'num']])}</thead>
        <tbody>${assetRows.map((b) => html`<tr><td>${b.code} · ${b.name}</td><td class="num mono">${money(b.bal)}</td></tr>`)}</tbody>
        <tfoot><tr><td>Total Assets</td><td class="num mono">${money(totalAssets)}</td></tr></tfoot></table>
      <table class="table"><thead>${tableHead(['Liabilities & Equity', ['Amount', 'num']])}</thead>
        <tbody>${liabRows.map((b) => html`<tr><td>${b.code} · ${b.name}</td><td class="num mono">${money(b.bal)}</td></tr>`)}
          ${equityRows.map((b) => html`<tr><td>${b.code} · ${b.name}</td><td class="num mono">${money(b.bal)}</td></tr>`)}
          <tr><td>Profit for the period</td><td class="num mono">${money(profit)}</td></tr></tbody>
        <tfoot><tr><td>Total Liabilities & Equity</td><td class="num mono">${money(r2(totalLiab + totalEquity))}</td></tr></tfoot></table>
    </div>${Math.abs(totalAssets - (totalLiab + totalEquity)) > 0.05 ? html`<div class="msg err" style="margin-top:12px">Balance sheet is out by ${money(totalAssets - totalLiab - totalEquity)}. Check journal entries.</div>` : ''}`;

    const cashTx = await q(c.env, `SELECT jl.*, j.narration FROM journal_lines jl JOIN journal j ON j.id=jl.journal_id
      WHERE jl.account_code IN ('1000','1010') ORDER BY jl.date DESC, jl.id DESC LIMIT 30`);
    const cashTable = html`<table class="table"><thead>${tableHead(['Date', 'Narration', 'Account', ['Cash In', 'num'], ['Cash Out', 'num']])}</thead>
      <tbody>${cashTx.map((l) => html`<tr><td>${niceDate(l.date)}</td><td>${l.narration}</td><td class="small muted">${l.account_code}</td>
        <td class="num mono">${l.debit ? amount(l.debit) : '-'}</td><td class="num mono">${l.credit ? amount(l.credit) : '-'}</td></tr>`)}</tbody>
      <tfoot><tr><td colspan="3">Balances</td><td class="num mono">${money(cashBal + bankBal)}</td><td></td></tr></tfoot></table>`;

    const bodies = {
      chart: card('Chart of Accounts', chartTable, { tight: true, icon: 'accounts', hint: 'All accounts with debit, credit and balance' }),
      vouchers: html`${card('Create Voucher', voucherForm)}<div style="height:16px"></div>${card('Voucher Register (Journal)', journalTable, { tight: true })}`,
      ledger: html`${card('General Ledger', glTable, { tight: true })}<div style="height:16px"></div>${card('Cash & Bank Book', cashTable, { tight: true })}`,
      trial: html`${card('Trial Balance', trialTable, { tight: true, hint: 'All accounts, all dates' })}`,
      pnl: html`<div class="grid g2">${card('Profit & Loss Statement', pnlTable, { tight: true })}${card('Cash & Bank Position', html`<div class="grid">${stat('Cash in Hand', money(cashBal), 'Account 1000', 'green')}${stat('Bank Balance', money(bankBal), 'Account 1010', 'blue')}${stat('Net Profit', money(profit), 'All transactions', profit > 0 ? 'green' : 'red')}</div>`)}</div>`,
      bs: html`${card('Balance Sheet', bsTable)}`,
    };

    return c.html(layout({
      user, active: '/accounts', title: 'Accounts & Finance Management',
      subtitle: 'Chart of accounts, vouchers, ledgers, trial balance and financial statements',
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`<div class="grid g4" style="margin-bottom:16px">
          ${stat('Cash in Hand', money(cashBal), 'Live cash balance', 'green')}
          ${stat('Bank Balance', money(bankBal), 'Live bank balance', 'blue')}
          ${stat('Total Income', money(income), 'Sales and other income', '')}
          ${stat('Net Profit', money(profit), 'Income − expenses', profit >= 0 ? 'green' : 'red')}
        </div>
        <div class="tabs">${TABS.map(([k, l]) => tabLink(k, l))}</div>
        ${bodies[tab] || bodies.chart}`,
    }));
  });

  app.post('/accounts/voucher', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const amt = r2(num(b.amount));
    const date = String(b.date || todayPK());
    if (c.get('user').role !== 'admin' && date < todayPK()) return backWith(c, '/recovery', 'err', 'Only Admin can backdate entries.');
    if (amt <= 0) return backWith(c, '/accounts?tab=vouchers', 'err', 'Enter a valid amount.');
    const modeAcc = b.mode === 'bank' ? '1010' : '1000';
    const kind = String(b.kind);
    let lines;
    if (kind === 'receipt') {
      lines = [{ account: modeAcc, debit: amt }, { account: String(b.credit_account), credit: amt }];
    } else {
      lines = [{ account: String(b.debit_account), debit: amt }, { account: modeAcc, credit: amt }];
    }
    const jid = await postJournal(c.env, { date, refType: kind === 'receipt' ? 'voucher_receipt' : 'voucher_payment', narration: b.narration || `${kind} voucher`, lines, userId: c.get('user').id });
    if (kind !== 'receipt' && ['6000', '6010', '6030'].includes(String(b.debit_account))) {
      await run(c.env, 'INSERT INTO expenses (date, van_id, category, amount, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?)',
        date, null, b.debit_account === '6000' ? 'fuel' : 'other', amt, b.narration || 'Manual expense', c.get('user').id, new Date().toISOString());
    }
    await logAction(c.env, c.get('user').id, c.get('user').username, 'account.voucher', `${kind} ${money(amt)} voucher #${jid}`);
    return backWith(c, '/accounts?tab=vouchers', 'ok', `${kind === 'receipt' ? 'Receipt' : 'Payment'} voucher posted.`);
  });

  // ---------- API: recovery ----------
  app.get('/api/recovery', async (c) => {
    const user = c.get('user');
    const search = String(c.req.query('q') || '').trim();
    const customers = await q(c.env, `SELECT cu.*, r.name AS route_name,
        COALESCE((SELECT SUM(jl.debit-jl.credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) AS balance
      FROM customers cu LEFT JOIN routes r ON r.id=cu.route_id
      ${search ? 'WHERE cu.name LIKE ? OR cu.code LIKE ?' : ''} ORDER BY balance DESC`,
      ...(search ? [`%${search}%`, `%${search}%`] : []));
    const rows = [];
    for (const cu of customers) {
      const bal = num(cu.balance);
      if (bal <= 0.009) continue;
      const ag = await customerAging(c.env, cu.id);
      rows.push({ ...cu, ag });
    }
    const total = r2(rows.reduce((t, r) => t + num(r.balance), 0));
    const receipts = await q(c.env, `SELECT p.*, cu.name FROM payments p JOIN customers cu ON cu.id=p.customer_id ORDER BY p.id DESC LIMIT 12`);
    return c.json({ rows, total, receipts });
  });

  // ---------- API: accounts ----------
  app.get('/api/accounts', async (c) => {
    const user = c.get('user');
    const from = c.req.query('from') || '2000-01-01';
    const to = c.req.query('to') || '2099-12-31';
    const balances = await accountBalances(c.env, from, to);
    const accounts = await q(c.env, 'SELECT * FROM accounts ORDER BY code');
    const cashBal = r2(balances.filter((b) => b.code === '1000').reduce((t, b) => t + num(b.debit) - num(b.credit), 0));
    const bankBal = r2(balances.filter((b) => b.code === '1010').reduce((t, b) => t + num(b.debit) - num(b.credit), 0));
    const income = r2(balances.filter((b) => b.type === 'income').reduce((t, b) => t + num(b.credit) - num(b.debit), 0));
    const expense = r2(balances.filter((b) => b.type === 'expense').reduce((t, b) => t + num(b.debit) - num(b.credit), 0));
    const profit = r2(income - expense);
    return c.json({ balances, accounts, cashBal, bankBal, income, expense, profit });
  });

  // ---------------- VEHICLE MAINTENANCE ----------------
  app.get('/maintenance', async (c) => {
    const user = c.get('user');
    const vans = await q(c.env, 'SELECT * FROM vans WHERE active = 1 ORDER BY number');
    const list = await q(c.env, `SELECT m.*, v.number AS van_number FROM vehicle_maintenance m
      LEFT JOIN vans v ON v.id = m.van_id ORDER BY m.date DESC, m.id DESC LIMIT 50`);
    const total = r2(list.reduce((t, x) => t + num(x.amount), 0));

    return c.html(layout({
      user, active: '/maintenance', title: 'Vehicle Maintenance',
      subtitle: 'Track van repairs, service, oil change, tyres and maintenance expenses',
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`
        <div class="grid g23">
          ${card('Maintenance History', html`<table class="table">
            <thead>${tableHead(['Date', 'Van', 'Category', 'Mode', 'Notes', ['Amount', 'num']])}</thead>
            <tbody>${list.length ? list.map((m) => html`<tr>
              <td>${niceDate(m.date)}</td><td><b>${m.van_number || '-'}</b></td>
              <td>${m.category || '-'}</td><td>${badge(m.mode || 'cash', 'mute')}</td>
              <td class="small muted">${m.notes || '-'}</td><td class="num mono">${money(m.amount)}</td>
            </tr>`) : emptyRow(6, 'No maintenance entries yet.')}</tbody>
            <tfoot><tr><td colspan="5">Total Recorded</td><td class="num mono">${money(total)}</td></tr></tfoot>
          </table>`, { tight: true })}
          ${card('Add Vehicle Maintenance', html`<form method="post" action="/maintenance">
            <div class="grid">
              ${field('Date', 'date', { type: 'date', value: todayPK(), required: true })}
              ${selectField('Van', 'van_id', vans.map((v) => [v.id, v.number]), { blank: 'Select van', required: true })}
              ${selectField('Category', 'category', [
                ['Oil Change / Service', 'Oil Change / Service'],
                ['Tyre / Brake', 'Tyre / Brake'],
                ['Engine / Mechanical', 'Engine / Mechanical'],
                ['Body / Wash', 'Body / Wash'],
                ['Other Maintenance', 'Other Maintenance'],
              ], { selected: 'Oil Change / Service' })}
              ${field('Amount (Rs)', 'amount', { type: 'number', step: '0.01', min: '1', required: true })}
              ${selectField('Paid From', 'mode', [['cash', 'Cash'], ['bank', 'Bank']], { selected: 'cash' })}
              ${field('Notes', 'notes', { placeholder: 'Workshop / bill details' })}
            </div>
            <div class="formfoot"><button class="btn primary" type="submit">Save Maintenance</button></div>
          </form>`, { hint: 'Posts automatically to 6040 · Vehicle Maintenance' })}
        </div>`,
    }));
  });

  app.post('/maintenance', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const date = String(b.date || todayPK());
    if (c.get('user').role !== 'admin' && date < todayPK()) return backWith(c, '/recovery', 'err', 'Only Admin can backdate entries.');
    const vanId = num(b.van_id);
    const amt = r2(num(b.amount));
    if (!vanId || amt <= 0) return backWith(c, '/maintenance', 'err', 'Select a van and enter a valid amount.');
    const mode = b.mode === 'bank' ? 'bank' : 'cash';
    const cat = String(b.category || 'Maintenance');
    const notes = String(b.notes || '');
    const now = new Date().toISOString();
    const id = (await run(c.env, 'INSERT INTO vehicle_maintenance (date, van_id, category, amount, mode, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)',
      date, vanId, cat, amt, mode, notes, c.get('user').id, now)).meta.last_row_id;
    await run(c.env, 'INSERT INTO expenses (date, van_id, category, amount, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?)',
      date, vanId, `maintenance:${cat}`, amt, notes || `Maintenance #${id}`, c.get('user').id, now);
    await postJournal(c.env, {
      date, refType: 'maintenance', refId: id, narration: `Vehicle maintenance (${cat}) #${id}`,
      lines: [
        { account: '6040', partyType: 'van', partyId: vanId, debit: amt },
        { account: mode === 'bank' ? '1010' : '1000', credit: amt },
      ], userId: c.get('user').id,
    });
    await logAction(c.env, c.get('user').id, c.get('user').username, 'maintenance.create', `Van #${vanId} ${cat} ${money(amt)}`);
    return backWith(c, '/maintenance', 'ok', `Maintenance saved (${money(amt)}).`);
  });

  // ---------------- COMPANY CLAIMS ----------------
  app.get('/claims', async (c) => {
    const user = c.get('user');
    const suppliers = await q(c.env, 'SELECT * FROM suppliers ORDER BY name');
    const list = await q(c.env, `SELECT cl.*, s.name AS supplier_name FROM claims cl
      LEFT JOIN suppliers s ON s.id = cl.supplier_id ORDER BY cl.date DESC, cl.id DESC LIMIT 50`);
    const pendingTotal = r2(list.filter((x) => x.status === 'pending').reduce((t, x) => t + num(x.amount), 0));
    const settledTotal = r2(list.filter((x) => x.status === 'settled').reduce((t, x) => t + num(x.settled_amount), 0));

    return c.html(layout({
      user, active: '/claims', title: 'Company Claims',
      subtitle: 'Track leakage, expiry, damage and scheme claims with suppliers',
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`
        <div class="grid g3" style="margin-bottom:16px">
          ${stat('Pending Claims', money(pendingTotal), `${list.filter((x) => x.status === 'pending').length} open claims`, 'red')}
          ${stat('Settled Claims', money(settledTotal), `${list.filter((x) => x.status === 'settled').length} settled`, 'green')}
          ${stat('Total Claim Entries', String(list.length), 'Latest 50 records', 'blue')}
        </div>
        <div class="grid g23">
          ${card('Claims Register', html`<table class="table">
            <thead>${tableHead(['Date', 'Company / Supplier', 'Type', ['Claimed', 'num'], ['Settled', 'num'], 'Status', 'Action'])}</thead>
            <tbody>${list.length ? list.map((cl) => html`<tr>
              <td>${niceDate(cl.date)}</td><td><b>${cl.supplier_name || '-'}</b><div class="small muted">${cl.notes || ''}</div></td>
              <td>${cl.claim_type || '-'}</td><td class="num mono">${money(cl.amount)}</td>
              <td class="num mono">${money(cl.settled_amount)}</td>
              <td>${cl.status === 'settled' ? badge('Settled', 'ok') : badge('Pending', 'warn')}</td>
              <td>${cl.status === 'pending' && WRITE.includes(user.role) ? html`<form method="post" action="/claims/${cl.id}/settle" style="display:flex;gap:4px;align-items:center">
                <input type="number" name="settled_amount" step="0.01" min="0" value="${cl.amount}" style="width:80px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px" />
                <button class="btn sm primary" type="submit">Settle</button>
              </form>` : '-'}</td>
            </tr>`) : emptyRow(7, 'No claims recorded yet.')}</tbody>
          </table>`, { tight: true })}
          ${card('New Company Claim', html`<form method="post" action="/claims">
            <div class="grid">
              ${field('Date', 'date', { type: 'date', value: todayPK(), required: true })}
              ${selectField('Company / Supplier', 'supplier_id', suppliers.map((s) => [s.id, s.name]), { blank: 'Select supplier', required: true })}
              ${selectField('Claim Type', 'claim_type', [
                ['Leakage / Bursting', 'Leakage / Bursting'],
                ['Damage / Expiry', 'Damage / Expiry'],
                ['Scheme / Discount', 'Scheme / Discount'],
                ['Other Claim', 'Other Claim'],
              ], { selected: 'Leakage / Bursting' })}
              ${field('Claim Amount (Rs)', 'amount', { type: 'number', step: '0.01', min: '1', required: true })}
              ${field('Notes', 'notes', { placeholder: 'Batch / invoice / details' })}
            </div>
            <div class="formfoot"><button class="btn primary" type="submit">Submit Claim</button></div>
          </form>`, { hint: 'Settling a claim posts recovery to 4030 · Company Claims' })}
        </div>`,
    }));
  });

  app.post('/claims', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const date = String(b.date || todayPK());
    if (c.get('user').role !== 'admin' && date < todayPK()) return backWith(c, '/recovery', 'err', 'Only Admin can backdate entries.');
    const supplierId = num(b.supplier_id);
    const amt = r2(num(b.amount));
    if (!supplierId || amt <= 0) return backWith(c, '/claims', 'err', 'Select a supplier and enter a valid claim amount.');
    const cid = c.get('companyId') || 1;
    await run(c.env, 'INSERT INTO claims (company_id, date, supplier_id, claim_type, amount, settled_amount, status, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      cid, date, supplierId, String(b.claim_type || 'Leakage / Bursting'), amt, 0, 'pending', String(b.notes || ''), c.get('user').id, new Date().toISOString());
    await logAction(c.env, c.get('user').id, c.get('user').username, 'claims.create', `Supplier #${supplierId} ${money(amt)}`);
    return backWith(c, '/claims', 'ok', `Claim recorded for ${money(amt)}.`);
  });

  app.post('/claims/:id/settle', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const id = num(c.req.param('id'));
    const cl = await one(c.env, 'SELECT * FROM claims WHERE id = ?', id);
    if (!cl) return backWith(c, '/claims', 'err', 'Claim not found.');
    if (cl.status === 'settled') return backWith(c, '/claims', 'err', 'Claim is already settled.');
    const b = await c.req.parseBody();
    const settled = r2(num(b.settled_amount, cl.amount));
    if (settled <= 0) return backWith(c, '/claims', 'err', 'Settled amount must be greater than 0.');
    await run(c.env, "UPDATE claims SET status='settled', settled_amount=? WHERE id=?", settled, id);
    await postJournal(c.env, {
      date: todayPK(), refType: 'claim', refId: id, narration: `Company claim settled #${id}`,
      lines: [
        { account: '1000', debit: settled },
        { account: '4030', credit: settled },
      ], userId: c.get('user').id,
    });
    await logAction(c.env, c.get('user').id, c.get('user').username, 'claims.settle', `Claim #${id} ${money(settled)}`);
    return backWith(c, '/claims', 'ok', `Claim #${id} settled for ${money(settled)}.`);
  });

  // ---------------- STAFF MANAGEMENT & PAYROLL ----------------
  app.get('/staff', async (c) => {
    const user = c.get('user');
    const today = todayPK();
    const month = String(c.req.query('month') || today.slice(0, 7));
    const attDate = String(c.req.query('date') || today);
    const staffList = await q(c.env, `SELECT st.*, sm.name AS salesman_name,
        COALESCE((SELECT SUM(debit - credit) FROM journal_lines WHERE account_code='1300' AND party_type='salesman' AND party_id=st.salesman_id),0) AS cash_shortfall,
        COALESCE((SELECT SUM(empty_missing) FROM settlements WHERE salesman_id=st.salesman_id AND status='posted' AND substr(date,1,7)=?),0) AS empty_missing_month,
        COALESCE((SELECT SUM(amount) FROM staff_advances WHERE staff_id=st.id AND substr(date,1,7)=?),0) AS advances_month,
        (SELECT status FROM staff_attendance WHERE staff_id=st.id AND date=?) AS att_today,
        (SELECT net_paid FROM staff_salaries WHERE staff_id=st.id AND month=?) AS salary_paid
      FROM staff st LEFT JOIN salesmen sm ON sm.id=st.salesman_id WHERE st.active=1 ORDER BY st.role, st.name`, month, month, attDate, month);
    const salesmen = await q(c.env, 'SELECT id, name FROM salesmen WHERE active=1 ORDER BY name');
    const advances = await q(c.env, `SELECT a.*, st.name AS staff_name, st.role FROM staff_advances a JOIN staff st ON st.id=a.staff_id ORDER BY a.date DESC, a.id DESC LIMIT 20`);

    return c.html(layout({
      user, active: '/staff', title: 'Staff & Payroll Management',
      subtitle: 'Drivers, salesmen & helpers: attendance, advances, shortfalls and monthly salaries',
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`
        <div class="grid g23" style="margin-bottom:16px">
          ${card(`Staff Directory & Payroll · ${month}`, html`<div class="table-wrap"><table class="table">
            <thead>${tableHead(['Name / Role', ['Salary', 'num'], ['Advances', 'num'], ['Shortfall', 'num'], 'Attendance', 'Pay Salary'])}</thead>
            <tbody>${staffList.length ? staffList.map((st) => {
              const net = Math.max(0, r2(num(st.monthly_salary) - num(st.advances_month) - Math.max(0, num(st.cash_shortfall))));
              return html`<tr>
                <td><b>${st.name}</b><div class="small muted">${st.role}${st.salesman_name ? ` · Khata: ${st.salesman_name}` : ''}${st.phone ? ` · ${st.phone}` : ''}</div></td>
                <td class="num mono">${money(st.monthly_salary)}</td>
                <td class="num mono">${money(st.advances_month)}</td>
                <td class="num mono" style="color:${num(st.cash_shortfall) > 0 ? 'var(--red)' : 'inherit'}">${money(Math.max(0, num(st.cash_shortfall)))}${num(st.empty_missing_month) > 0 ? html`<div class="small muted">${amount(st.empty_missing_month)} empty</div>` : ''}</td>
                <td><form method="post" action="/staff/attendance" style="display:flex;gap:4px;align-items:center">
                  <input type="hidden" name="staff_id" value="${st.id}" /><input type="hidden" name="date" value="${attDate}" />
                  <select name="status" style="padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px">
                    <option value="present" ${st.att_today === 'present' ? raw('selected') : ''}>Present</option>
                    <option value="absent" ${st.att_today === 'absent' ? raw('selected') : ''}>Absent</option>
                    <option value="leave" ${st.att_today === 'leave' ? raw('selected') : ''}>Leave</option>
                  </select>
                  <button class="btn sm" type="submit">Save</button>
                </form></td>
                <td>${st.salary_paid !== null && st.salary_paid !== undefined ? badge(`Paid ${money(st.salary_paid)}`, 'ok') : html`<form method="post" action="/staff/salary" style="display:flex;gap:4px;align-items:center">
                  <input type="hidden" name="staff_id" value="${st.id}" /><input type="hidden" name="month" value="${month}" />
                  <input type="hidden" name="shortfall_deducted" value="${Math.max(0, num(st.cash_shortfall))}" />
                  <input type="number" step="0.01" min="0" name="pay_amount" value="${net}" title="Amount to pay (Rs)" aria-label="Pay amount for ${st.name}" style="width:92px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px" />
                  <button class="btn sm primary" type="submit">Pay</button>
                </form>`}</td>
              </tr>`;
            }) : emptyRow(6, 'No staff added yet.')}</tbody>
          </table></div>`, { tight: true, hint: `Attendance date: ${niceDate(attDate)} · Net salary deducts month advances & entered shortfall` })}
          <div class="grid">
            ${card('Add Staff Member', html`<form method="post" action="/staff">
              <div class="grid">
                ${field('Full Name', 'name', { required: true, placeholder: 'e.g. Tariq Mahmood' })}
                ${selectField('Role', 'role', [['Driver', 'Driver'], ['Salesman', 'Salesman'], ['Helper', 'Helper'], ['Warehouse', 'Warehouse']], { selected: 'Driver' })}
                ${field('Phone', 'phone', { placeholder: '0300-0000000' })}
                ${field('Monthly Salary (Rs)', 'monthly_salary', { type: 'number', step: '0.01', min: 0, required: true })}
                ${selectField('Link Salesman Khata (optional)', 'salesman_id', salesmen.map((s) => [s.id, s.name]), { blank: 'None' })}
              </div>
              <div class="formfoot"><button class="btn primary" type="submit">Save Staff</button></div>
            </form>`)}
            ${card('Give Staff Advance', html`<form method="post" action="/staff/advance">
              <div class="grid">
                ${selectField('Staff Member', 'staff_id', staffList.map((s) => [s.id, `${s.name} (${s.role})`]), { blank: 'Select staff', required: true })}
                ${field('Date', 'date', { type: 'date', value: today, required: true })}
                ${field('Advance Amount (Rs)', 'amount', { type: 'number', step: '0.01', min: 1, required: true })}
                ${selectField('Mode', 'mode', [['cash', 'Cash'], ['bank', 'Bank']], { selected: 'cash' })}
                ${field('Notes', 'notes', { placeholder: 'Reason / remarks' })}
              </div>
              <div class="formfoot"><button class="btn dark" type="submit">Record Advance</button></div>
            </form>`)}
          </div>
        </div>
        ${card('Recent Staff Advances', html`<table class="table">
          <thead>${tableHead(['Date', 'Staff', 'Role', 'Mode', 'Notes', ['Amount', 'num']])}</thead>
          <tbody>${advances.length ? advances.map((a) => html`<tr><td>${niceDate(a.date)}</td><td><b>${a.staff_name}</b></td><td>${a.role}</td><td>${a.mode}</td><td class="small muted">${a.notes || '-'}</td><td class="num mono">${money(a.amount)}</td></tr>`) : emptyRow(6, 'No advances recorded.')}</tbody>
        </table>`, { tight: true })}`,
    }));
  });

  app.post('/staff', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const name = String(b.name || '').trim();
    if (!name) return backWith(c, '/staff', 'err', 'Staff name is required.');
    await run(c.env, 'INSERT INTO staff (name, role, phone, monthly_salary, salesman_id, active, created_at) VALUES (?,?,?,?,?,1,?)',
      name, String(b.role || 'Driver'), String(b.phone || ''), r2(num(b.monthly_salary)), num(b.salesman_id) || null, new Date().toISOString());
    await logAction(c.env, c.get('user').id, c.get('user').username, 'staff.create', name);
    return backWith(c, '/staff', 'ok', `Staff member ${name} added.`);
  });

  app.post('/staff/attendance', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const sid = num(b.staff_id);
    const date = String(b.date || todayPK());
    const status = ['present', 'absent', 'leave'].includes(b.status) ? b.status : 'present';
    if (!sid) return backWith(c, '/staff', 'err', 'Invalid staff.');
    await run(c.env, `INSERT INTO staff_attendance (date, staff_id, status) VALUES (?,?,?) ON CONFLICT(date, staff_id) DO UPDATE SET status=excluded.status`, date, sid, status);
    return backWith(c, '/staff', 'ok', 'Attendance updated.');
  });

  app.post('/staff/advance', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const sid = num(b.staff_id);
    const amt = r2(num(b.amount));
    const date = String(b.date || todayPK());
    if (c.get('user').role !== 'admin' && date < todayPK()) return backWith(c, '/staff', 'err', 'Only Admin can backdate entries.');
    if (!sid || amt <= 0) return backWith(c, '/staff', 'err', 'Select staff and enter a valid advance amount.');
    const mode = b.mode === 'bank' ? 'bank' : 'cash';
    const id = (await run(c.env, 'INSERT INTO staff_advances (date, staff_id, amount, mode, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?)',
      date, sid, amt, mode, String(b.notes || ''), c.get('user').id, new Date().toISOString())).meta.last_row_id;
    await postJournal(c.env, {
      date, refType: 'staff_advance', refId: id, narration: `Staff advance #${id}`,
      lines: [{ account: '1310', partyType: 'staff', partyId: sid, debit: amt }, { account: mode === 'bank' ? '1010' : '1000', credit: amt }],
      userId: c.get('user').id,
    });
    return backWith(c, '/staff', 'ok', `Advance of ${money(amt)} recorded.`);
  });

  app.post('/staff/salary', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const sid = num(b.staff_id);
    const month = String(b.month || todayPK().slice(0, 7));
    const st = await one(c.env, 'SELECT * FROM staff WHERE id = ?', sid);
    if (!st) return backWith(c, '/staff', 'err', 'Staff member not found.');
    const dup = await one(c.env, 'SELECT id FROM staff_salaries WHERE month = ? AND staff_id = ?', month, sid);
    if (dup) return backWith(c, '/staff', 'err', `Salary already paid for ${month}.`);
    const advRow = await one(c.env, 'SELECT COALESCE(SUM(amount),0) AS a FROM staff_advances WHERE staff_id = ? AND substr(date,1,7) = ?', sid, month);
    const advDed = r2(num(advRow?.a));
    const shortDed = st.salesman_id ? Math.max(0, r2(num(b.shortfall_deducted))) : 0;
    const base = r2(num(st.monthly_salary));
    const hasPayAmt = b.pay_amount !== undefined && String(b.pay_amount).trim() !== '';
    const netPaid = hasPayAmt ? Math.max(0, r2(num(b.pay_amount))) : Math.max(0, r2(base - advDed - shortDed));
    const id = (await run(c.env, 'INSERT INTO staff_salaries (month, staff_id, base_salary, advances_deducted, shortfall_deducted, net_paid, mode, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      month, sid, base, advDed, shortDed, netPaid, 'cash', '', c.get('user').id, new Date().toISOString())).meta.last_row_id;
    const expenseDebit = r2(netPaid + advDed + shortDed);
    const lines = [];
    if (expenseDebit > 0) lines.push({ account: '6050', debit: expenseDebit });
    if (netPaid > 0) lines.push({ account: '1000', credit: netPaid });
    if (advDed > 0) lines.push({ account: '1310', partyType: 'staff', partyId: sid, credit: advDed });
    if (shortDed > 0 && st.salesman_id) lines.push({ account: '1300', partyType: 'salesman', partyId: st.salesman_id, credit: shortDed });
    if (lines.length) await postJournal(c.env, { date: todayPK(), refType: 'staff_salary', refId: id, narration: `Salary ${st.name} (${month})`, lines, userId: c.get('user').id });
    return backWith(c, '/staff', 'ok', `Salary paid for ${st.name}: ${money(netPaid)}.`);
  });
}
