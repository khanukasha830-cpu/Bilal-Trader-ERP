import { html, raw } from 'hono/html';
import { q, one, run, r2, postJournal, addStock, logAction, todayPK, salesmanOutstanding, partyBalance } from '../db.js';
import { num, money, amount, niceDate, assignmentFor, getIssuance, backWith } from '../lib.js';
import { layout, card, stat, field, selectField, badge, tableHead, emptyRow, statusBadge, flowBar, iconSvg } from '../ui.js';

const WRITE = ['admin', 'manager'];
const guard = (c, roles = WRITE) => (roles.includes(c.get('user').role) ? null : c.text('You do not have permission for this action.', 403));

async function postSettlement(c, settlementId) {
  const user = c.get('user');
  const s = await one(c.env, 'SELECT * FROM settlements WHERE id = ?', settlementId);
  if (!s) return { error: 'Settlement not found.' };
  if (s.status !== 'draft') return { error: 'This settlement is already posted.' };

  const items = await q(c.env, 'SELECT * FROM settlement_items WHERE settlement_id = ?', settlementId);
  const costValue = r2(items.reduce((t, i) => t + num(i.sold_qty) * num(i.cost_rate), 0));
  const lines = [
    { account: '1300', partyType: 'salesman', partyId: s.salesman_id, debit: s.cash_sales },
    { account: '4000', credit: s.sales_value },
  ];
  const credits = await q(c.env, 'SELECT * FROM settlement_credits WHERE settlement_id = ?', settlementId);
  for (const cr of credits) {
    lines.push({ account: '1100', partyType: 'customer', partyId: cr.customer_id, debit: cr.amount });
  }
  if (s.credit_sales > 0 && credits.length === 0) {
    lines.push({ account: '1100', debit: s.credit_sales });
  }
  const recs = await q(c.env, 'SELECT * FROM settlement_recoveries WHERE settlement_id = ?', settlementId);
  for (const rc of recs) {
    lines.push({ account: '1300', partyType: 'salesman', partyId: s.salesman_id, debit: rc.amount });
    lines.push({ account: '1100', partyType: 'customer', partyId: rc.customer_id, credit: rc.amount });
  }
  if (s.fuel > 0) {
    lines.push({ account: '6000', debit: s.fuel });
    lines.push({ account: '1300', partyType: 'salesman', partyId: s.salesman_id, credit: s.fuel });
  }
  if (s.other_expense > 0) {
    lines.push({ account: '6010', debit: s.other_expense });
    lines.push({ account: '1300', partyType: 'salesman', partyId: s.salesman_id, credit: s.other_expense });
  }
  if (s.cash_received > 0) {
    lines.push({ account: '1000', debit: s.cash_received });
    lines.push({ account: '1300', partyType: 'salesman', partyId: s.salesman_id, credit: s.cash_received });
  }
  lines.push({ account: '5000', debit: costValue });
  lines.push({ account: '1150', partyType: 'van', partyId: s.van_id, credit: costValue });

  await postJournal(c.env, {
    date: s.date, refType: 'settlement', refId: s.id,
    narration: `Van settlement #STL-${String(s.id).padStart(4, '0')}`, lines, userId: user.id,
  });

  await run(c.env, 'INSERT INTO expenses (date, van_id, category, amount, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?)',
    s.date, s.van_id, 'settlement', s.expenses, `Settlement #${s.id}`, user.id, new Date().toISOString());

  for (const it of items) {
    if (num(it.sold_qty) === 0) continue;
    await run(c.env, `INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      s.date, it.product_id, 'van', s.van_id, -num(it.sold_qty), it.cost_rate, r2(num(it.sold_qty) * num(it.cost_rate)), 'spot_sale', 'settlement', s.id, 'Spot sales sold stock', user.id, new Date().toISOString());
    if (num(it.remaining_qty) > 0) {
      await run(c.env, `INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        s.date, it.product_id, 'van', s.van_id, -num(it.remaining_qty), it.cost_rate, r2(num(it.remaining_qty) * num(it.cost_rate)), 'stock_return', 'settlement', s.id, 'Unsold stock returned', user.id, new Date().toISOString());
    }
  }

  await run(c.env, `UPDATE settlements SET status='posted', posted_by=?, posted_at=?, cost_value=? WHERE id = ?`,
    user.id, new Date().toISOString(), costValue, s.id);

  await logAction(c.env, user.id, user.username, 'settlement.post', `Settlement #${s.id} closing ${money(s.closing_balance)}`);
  return { ok: true };
}

export function settlementRoutes(app) {
  app.get('/settlement', async (c) => {
    const user = c.get('user');
    const from = c.req.query('from') || todayPK();
    const to = c.req.query('to') || todayPK();
    const list = await q(c.env, `SELECT st.*, v.number, s.name AS salesman, r.name AS route,
        (SELECT COUNT(*) FROM settlement_credits x WHERE x.settlement_id=st.id) AS credit_parties
      FROM settlements st LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen s ON s.id=st.salesman_id
      LEFT JOIN routes r ON r.id=st.route_id WHERE st.date BETWEEN ? AND ? ORDER BY st.date DESC, st.id DESC`, from, to);
    const posted = list.filter((x) => x.status === 'posted');
    const rows = list.map((s) => html`<tr>
      <td>${niceDate(s.date)}</td><td><b>${s.number}</b></td><td>${s.salesman || '-'}</td>
      <td class="num mono">${money(s.sales_value)}</td><td class="num mono">${money(s.cash_sales)}</td>
      <td class="num mono">${money(s.credit_sales)}</td><td class="num mono">${money(s.recovery)}</td>
      <td class="num mono">${money(s.expenses)}</td><td class="num mono">${money(s.cash_received)}</td>
      <td class="num mono" style="color:${num(s.closing_balance) > 0 ? 'var(--red)' : 'inherit'}">${money(s.closing_balance)}</td>
      <td>${statusBadge(s.status)}</td>
      <td><a class="btn sm" href="/settlement/${s.id}">Slip</a>${s.status === 'draft' && WRITE.includes(user.role) ? html` <form method="post" action="/settlement/${s.id}/post" style="display:inline"><button class="btn sm primary" type="submit">Post</button></form>` : ''}</td></tr>`);

    return c.html(layout({
      user, active: '/settlement', title: 'Van Settlement Management',
      subtitle: 'Daily stock reconciliation, cash, credit, recovery and cash shortage',
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions: html`<a class="btn primary" href="/settlement/new">${raw(iconSvg('plus'))} New Settlement</a>`.toString(),
      children: html`
        ${flowBar('/settlement')}
        <div class="grid g4" style="margin-bottom:16px">
          ${stat('Net Sales', money(posted.reduce((t, s) => t + num(s.sales_value), 0)), `${posted.length} posted settlements`, '')}
          ${stat('Cash Sales', money(posted.reduce((t, s) => t + num(s.cash_sales), 0)), 'Collected in cash', 'green')}
          ${stat('Credit Sales', money(posted.reduce((t, s) => t + num(s.credit_sales), 0)), 'On party accounts', 'blue')}
          ${stat('Cash Shortage', money(posted.reduce((t, s) => t + Math.max(0, num(s.closing_balance)), 0)), 'Still receivable from salesmen', 'red')}
        </div>
        <form method="get" action="/settlement" class="dp-bar no-print">
          <div class="dp-field">${raw(iconSvg('calendar'))}<input type="date" name="from" value="${from}" aria-label="From date" /></div>
          <span class="dp-sep">→</span>
          <div class="dp-field">${raw(iconSvg('calendar'))}<input type="date" name="to" value="${to}" aria-label="To date" /></div>
          <button class="btn primary sm" type="submit">Apply</button>
          <div class="dp-quick"><a class="dp-chip ${from === todayPK() && to === todayPK() ? 'on' : ''}" href="/settlement">Today</a></div>
        </form>
        <section class="panel purchase-panel">
          <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('settlement'))}</div><div><h2>Settlement Register</h2><p>${from === to ? niceDate(from) : `${niceDate(from)} to ${niceDate(to)}`}</p></div></div>
          <div class="table-wrap"><table class="table"><thead>${tableHead(['Date', 'Van', 'Salesman', ['Net Sales', 'num'], ['Cash', 'num'], ['Credit', 'num'], ['Recovery', 'num'], ['Expense', 'num'], ['Cash Recv.', 'num'], ['Closing', 'num'], 'Status', ''])}</thead>
            <tbody>${rows.length ? rows : html`<tr><td colspan="12"><div class="empty-state">${raw(iconSvg('settlement'))}<b>No records found.</b><span>No settlements in this range.</span></div></td></tr>`}</tbody></table></div>
          <div class="catfoot">${rows.length ? `Showing 1–${rows.length} of ${rows.length} settlements` : 'No settlements in this range.'}</div>
        </section>
        <div class="help">Closing balance = previous outstanding + cash sales + recovery − expenses − actual cash received. A positive closing balance is a cash shortage. A negative value is excess cash.</div>`,
    }));
  });

  app.get('/settlement/new', async (c) => {
    const user = c.get('user');
    const date = c.req.query('date') || todayPK();
    const vans = await q(c.env, `SELECT DISTINCT v.* FROM vans v WHERE v.active=1 ORDER BY v.number`);
    const customers = await q(c.env, 'SELECT id, code, name FROM customers WHERE active=1 ORDER BY name');
    const vanId = num(c.req.query('van')) || 0;

    const picker = html`<form method="get" action="/settlement/new" class="formgrid">
      ${selectField('Van Number', 'van', vans.map((v) => [v.id, v.number]), { required: true, blank: 'Select van' })}
      ${field('Settlement Date', 'date', { type: 'date', value: date, required: true })}
      <div style="display:flex;align-items:flex-end"><button class="btn primary" type="submit">Load Morning Stock</button></div>
    </form>`;

    if (!vanId) {
      return c.html(layout({
        user, active: '/settlement', title: 'New Van Settlement',
        subtitle: 'Select the van and date to load the morning issue',
        children: html`${flowBar('/settlement')}<div class="grid g13">${card('Start Settlement', html`<p class="muted small">The settlement screen loads the morning issuance automatically. Enter the evening remaining stock, party credit, recovery and cash received.</p>${picker}`, { hint: 'Van settlement main screen' })}
          ${card('Today\'s Pending Vans', await pendingVans(c.env, date), { tight: true })}</div>`,
      }));
    }

    const asg = await assignmentFor(c.env, date, vanId);
    const iss = await getIssuance(c.env, date, vanId);
    const existing = await one(c.env, 'SELECT id FROM settlements WHERE date=? AND van_id=?', date, vanId);
    if (existing) return c.redirect(`/settlement/${existing.id}?ok=${encodeURIComponent('Settlement already exists for this van and date.')}`);

    if (!iss) {
      return c.html(layout({
        user, active: '/settlement', title: 'New Van Settlement', subtitle: `${niceDate(date)} · Van selected`,
        actions: html`<a class="btn" href="/settlement/new">← Change Van</a>`.toString(),
        err: `No morning issuance found for this van on ${niceDate(date)}.`,
        children: card('Morning Stock Not Found', html`<p class="small muted">Issue stock to this van first. Then the settlement screen will load every issued product automatically.</p>
          <div class="rowline"><a class="btn primary" href="/issuance?van=${vanId}&date=${date}">Go to Morning Issuance</a></div>`),
      }));
    }

    const prev = asg ? await salesmanOutstanding(c.env, asg.salesman_id) : 0;
    const productIds = new Set(iss.items.map((i) => i.product_id));

    const stockRows = iss.items.map((it) => html`<tr class="srow" data-issued="${it.qty}" data-rate="${it.rate}" data-cost="${it.purchase_rate}">
      <td>${it.name}<div class="small muted">${it.sku}</div></td>
      <td class="num mono">${amount(it.qty)}</td>
      <td class="num mono">${amount(it.rate)}</td>
      <td><input type="number" min="0" max="${it.qty}" step="0.01" value="0" class="rem" name="rem[${it.product_id}]" style="border:1px solid #cbd5e1;border-radius:6px;padding:5px 7px;width:100%" /></td>
      <td class="num mono sold">${amount(it.qty)}</td>
      <td class="num mono val">${amount(it.qty * it.rate)}</td>
    </tr>`);

    const creditRow = (i) => html`<tr>
      <td><select name="credits[${i}][customer_id]" style="width:100%;border:1px solid #cbd5e1;border-radius:6px;padding:5px 7px;font-size:12.5px">
        <option value="">Select party</option>${customers.map((cu) => html`<option value="${cu.id}">${cu.name} (${cu.code})</option>`)}</select></td>
      <td><input type="number" min="0" step="0.01" name="credits[${i}][amount]" value="0" class="creditAmt" style="border:1px solid #cbd5e1;border-radius:6px;padding:5px 7px;width:100%" /></td>
      <td><button type="button" class="btn sm" onclick="removeRow(this);recalcSettlement()">×</button></td></tr>`;
    const recoveryRow = (i) => html`<tr>
      <td><select name="recoveries[${i}][customer_id]" style="width:100%;border:1px solid #cbd5e1;border-radius:6px;padding:5px 7px;font-size:12.5px">
        <option value="">Select party</option>${customers.map((cu) => html`<option value="${cu.id}">${cu.name} (${cu.code})</option>`)}</select></td>
      <td><input type="number" min="0" step="0.01" name="recoveries[${i}][amount]" value="0" class="recAmt" style="border:1px solid #cbd5e1;border-radius:6px;padding:5px 7px;width:100%" /></td>
      <td><button type="button" class="btn sm" onclick="removeRow(this);recalcSettlement()">×</button></td></tr>`;

    return c.html(layout({
      user, active: '/settlement', title: 'Van Settlement · Main Screen',
      subtitle: `${iss.id ? 'ISS-' + String(iss.id).padStart(4, '0') : ''} · ${niceDate(date)} · ${asg?.route_name || '-'}`,
      actions: html`<a class="btn" href="/settlement/new">← Change Van</a><a class="btn" href="/issuance/${iss.id}">Issuance Slip</a>`.toString(),
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`${flowBar('/settlement')}<form method="post" action="/settlement" id="settleForm">
        <input type="hidden" name="date" value="${date}" />
        <input type="hidden" name="van_id" value="${vanId}" />
        <input type="hidden" name="issuance_id" value="${iss.id}" />
        <input type="hidden" name="prev_value" value="${prev}" id="prevOut" />
        <div class="grid g23">
          <div class="grid">
            ${card(`Morning Stock · ${asg?.van_number || ''}`, html`<table class="table items" id="stockTable">
              <thead>${tableHead(['Product', ['Issued Qty', 'num'], ['Rate', 'num'], 'Remaining / Return', ['Sold Qty', 'num'], ['Sold Value', 'num']])}</thead>
              <tbody>${stockRows}</tbody>
              <tfoot><tr><td colspan="3">Totals</td><td class="num" id="totRem">0</td><td class="num" id="totSold">0</td><td class="num" id="totSoldVal">Rs 0</td></tr></tfoot></table>`, { tight: true, hint: 'Enter evening remaining quantity. Sold stock is calculated automatically.' })}
            ${card('Party-Wise Credit Sales', html`<table class="table items"><thead>${tableHead(['Customer / Party', ['Credit Amount', 'num'], ''])}</thead>
              <tbody id="creditBody">${[0, 1].map((i) => creditRow(i))}</tbody></table>
              <div class="rowline" style="margin-top:8px"><button type="button" class="btn sm" onclick="addCreditRow()">+ Add Party Credit</button>
              <span class="small muted">Total credit: <b id="creditTotal">Rs 0</b></span></div>
              <template id="creditRowTpl">${creditRow('__i__')}</template>`, { hint: 'Air-tight credit entry: every credit sale is tied to a customer ledger' })}
            ${card('Customer-Wise Recovery', html`<table class="table items"><thead>${tableHead(['Customer / Party', ['Recovery Amount', 'num'], ''])}</thead>
              <tbody id="recBody">${[0].map((i) => recoveryRow(i))}</tbody></table>
              <div class="rowline" style="margin-top:8px"><button type="button" class="btn sm" onclick="addRecRow()">+ Add Recovery</button>
              <span class="small muted">Total recovery: <b id="recTotal">Rs 0</b></span></div>
              <template id="recRowTpl">${recoveryRow('__i__')}</template>`, { hint: 'Recovery is old outstanding collected in cash by the salesman' })}
          </div>
          <div class="grid">
            ${card('Settlement Summary', html`
              <div class="kv" style="grid-template-columns:1fr">
                ${prev !== 0 ? html`<div><span><b>Opening Balance</b></span><b id="sumOpening" style="color:${prev > 0 ? 'var(--red)' : 'var(--green)'}">${money(prev)}</b></div>` : ''}
                <div><span>Van</span><b>${asg?.van_number || '-'}</b></div>
                <div><span>Salesman</span><b>${asg?.salesman_name || '-'}</b></div>
                <div><span>Route</span><b>${asg?.route_name || '-'}</b></div>
                <div><span>Net Sales Value</span><b id="sumSales">Rs 0</b></div>
                <div><span>Credit Sales</span><b id="sumCredit">Rs 0</b></div>
                <div><span>Cash Sales</span><b id="sumCash">Rs 0</b></div>
                <div><span>Recovery</span><b id="sumRec">Rs 0</b></div>
                <div><span>Fuel Expense</span><b id="sumFuel">Rs 0</b></div>
                <div><span>Other Expense</span><b id="sumOther">Rs 0</b></div>
                <div><span>Previous Outstanding (Opening Balance)</span><b>${money(prev)}</b></div>
                <div style="border-top:2px solid var(--ink);margin-top:6px;padding-top:6px"><span><b>Total Receivable</b></span><b id="sumReceivable">Rs 0</b></div>
                <div><span>Actual Cash Received</span><b id="sumReceived">Rs 0</b></div>
                <div><span>Short / Excess Cash</span><b id="sumClosing" style="color:var(--red)">Rs 0</b></div>
              </div>
              <div class="grid" style="margin-top:12px">
                ${field('Fuel Expense (Rs)', 'fuel', { type: 'number', step: '0.01', value: 0 })}
                ${field('Other Expenses (Rs)', 'other_expense', { type: 'number', step: '0.01', value: 0 })}
                ${field('Actual Cash Received (Rs)', 'cash_received', { type: 'number', step: '0.01', value: 0, required: true })}
                ${field('Notes', 'notes', { placeholder: 'Cash shortage reason, remarks' })}
              </div>
              <div id="cashHint" class="small muted" style="margin-top:8px"></div>
              <div class="formfoot" style="flex-direction:column">
                ${WRITE.includes(user.role) ? html`<button class="btn primary" type="submit" name="action" value="post" style="width:100%;justify-content:center">Save & Post Settlement</button>` : ''}
                <button class="btn dark" type="submit" name="action" value="save" style="width:100%;justify-content:center">Save as Draft</button>
              </div>`, { hint: 'Cash and credit entries update customer and salesman ledgers on posting' })}
            ${card('Posting Rules', html`<ul class="small muted" style="margin:0;padding-left:18px;line-height:1.9">
              <li>One settlement per van per day. Duplicate entry is blocked.</li>
              <li>Remaining stock cannot be more than issued stock.</li>
              <li>Credit sales cannot be more than net sales.</li>
              <li>Posted settlements cannot be edited or deleted.</li>
              <li>Only Admin and Manager can post.</li></ul>`)}
          </div>
        </div>
        <script>
        var CREDIT_MAX = ${iss.total_value};
        function addCreditRow(){
          var tpl = document.getElementById('creditRowTpl'); var body = document.getElementById('creditBody');
          var n = body.querySelectorAll('tr').length; var frag = tpl.content.cloneNode(true);
          frag.querySelectorAll('[name]').forEach(function(el){ el.name = el.name.replaceAll('__i__', n); });
          body.appendChild(frag); recalcSettlement();
        }
        function addRecRow(){
          var tpl = document.getElementById('recRowTpl'); var body = document.getElementById('recBody');
          var n = body.querySelectorAll('tr').length; var frag = tpl.content.cloneNode(true);
          frag.querySelectorAll('[name]').forEach(function(el){ el.name = el.name.replaceAll('__i__', n); });
          body.appendChild(frag); recalcSettlement();
        }
        function recalcSettlement(){
          var sales = 0, rem = 0, sold = 0;
          document.querySelectorAll('#stockTable tr.srow').forEach(function(tr){
            var issued = parseFloat(tr.dataset.issued)||0;
            var rate = parseFloat(tr.dataset.rate)||0;
            var inp = tr.querySelector('.rem');
            var r = parseFloat(inp.value)||0;
            if(r > issued) r = issued;
            if(r < 0) r = 0;
            var s = Math.max(0, issued - r);
            tr.querySelector('.sold').textContent = fmt(s);
            tr.querySelector('.val').textContent = fmt(s*rate);
            sales += s*rate; rem += r; sold += s;
          });
          var credit = 0;
          document.querySelectorAll('.creditAmt').forEach(function(i){ credit += parseFloat(i.value)||0; });
          var rec = 0;
          document.querySelectorAll('.recAmt').forEach(function(i){ rec += parseFloat(i.value)||0; });
          var fuel = nval('fuel'), other = nval('other_expense'), prev = nval('prevOut');
          var cash = Math.max(0, sales - credit);
          var expenses = fuel + other;
          var receivable = cash + rec + prev - expenses;
          var received = nval('cash_received');
          var closing = receivable - received;
          document.getElementById('totRem').textContent = fmt(rem);
          document.getElementById('totSold').textContent = fmt(sold);
          document.getElementById('totSoldVal').textContent = 'Rs ' + fmt(sales);
          document.getElementById('creditTotal').textContent = 'Rs ' + fmt(credit);
          document.getElementById('recTotal').textContent = 'Rs ' + fmt(rec);
          document.getElementById('sumSales').textContent = 'Rs ' + fmt(sales);
          document.getElementById('sumCredit').textContent = 'Rs ' + fmt(credit);
          document.getElementById('sumCash').textContent = 'Rs ' + fmt(cash);
          document.getElementById('sumRec').textContent = 'Rs ' + fmt(rec);
          document.getElementById('sumFuel').textContent = 'Rs ' + fmt(fuel);
          document.getElementById('sumOther').textContent = 'Rs ' + fmt(other);
          document.getElementById('sumReceivable').textContent = 'Rs ' + fmt(receivable);
          document.getElementById('sumReceived').textContent = 'Rs ' + fmt(received);
          document.getElementById('sumClosing').textContent = 'Rs ' + fmt(closing);
          document.getElementById('sumClosing').style.color = closing > 0 ? 'var(--red)' : 'var(--green)';
          var hint = document.getElementById('cashHint');
          if(credit > sales + 0.01){ hint.textContent = 'Credit entries are more than net sales. Correct the amounts.'; hint.style.color = '#a52c43'; }
          else if(closing > 0){ hint.textContent = 'Cash shortage of Rs ' + fmt(closing) + ' will be added to the salesman outstanding.'; hint.style.color = '#a52c43'; }
          else if(closing < 0){ hint.textContent = 'Excess cash of Rs ' + fmt(-closing) + ' reduces the salesman outstanding.'; hint.style.color = '#0f7b4f'; }
          else { hint.textContent = 'Cash matches the total receivable.'; hint.style.color = ''; }
        }
        document.addEventListener('input', function(e){ if(e.target.closest('#settleForm')) recalcSettlement(); });
        window.addEventListener('DOMContentLoaded', recalcSettlement);
        </script>`,
    }));
  });

  app.post('/settlement', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const user = c.get('user');
    const b = await c.req.parseBody();
    const date = String(b.date || todayPK());
    const vanId = num(b.van_id);
    const iss = await one(c.env, 'SELECT * FROM issuances WHERE id = ? AND van_id = ?', num(b.issuance_id), vanId);
    if (!iss) return backWith(c, '/settlement/new', 'err', 'Morning issuance not found.');
    const dup = await one(c.env, 'SELECT id FROM settlements WHERE date=? AND van_id=?', date, vanId);
    if (dup) return backWith(c, '/settlement/new', 'err', 'Settlement already exists for this van and date.');

    const asg = await assignmentFor(c.env, date, vanId);
    const issuedItems = await q(c.env, 'SELECT ii.*, p.purchase_rate FROM issuance_items ii JOIN products p ON p.id=ii.product_id WHERE ii.issuance_id=?', iss.id);
    const rows = [];
    for (const it of issuedItems) {
      let rem = num(b[`rem[${it.product_id}]`]);
      if (rem < 0) rem = 0;
      if (rem > num(it.qty)) return backWith(c, `/settlement/new?van=${vanId}&date=${date}`, 'err', 'Remaining stock cannot be more than issued stock.');
      const sold = r2(num(it.qty) - rem);
      rows.push({ pid: it.product_id, issued: num(it.qty), rem, sold, rate: num(it.rate), cost: num(it.purchase_rate), value: r2(sold * num(it.rate)) });
    }
    const salesValue = r2(rows.reduce((t, r) => t + r.value, 0));

    const credits = [];
    for (const key of Object.keys(b)) {
      const m = key.match(/^credits\[(\d+)\]\[customer_id\]$/);
      if (!m) continue;
      const i = m[1];
      const cid = num(b[`credits[${i}][customer_id]`]);
      const amt = r2(num(b[`credits[${i}][amount]`]));
      if (cid && amt > 0) credits.push({ cid, amt });
    }
    const recs = [];
    for (const key of Object.keys(b)) {
      const m = key.match(/^recoveries\[(\d+)\]/);
      if (!m) continue;
      // handled below with explicit keys
    }
    for (const key of Object.keys(b)) {
      const m = key.match(/^recoveries\[(\d+)\]\[customer_id\]$/);
      if (!m) continue;
      const i = m[1];
    }
    for (const key of Object.keys(b)) {
      const m = key.match(/^recoveries\[(\d+)\]\[amount\]$/);
      if (!m) continue;
      const i = m[1];
      const cid = num(b[`recoveries[${i}][customer_id]`]);
      const amt = r2(num(b[`recoveries[${i}][amount]`]));
      if (cid && amt > 0) recs.push({ cid, amt });
    }

    const creditTotal = r2(credits.reduce((t, x) => t + x.amt, 0));
    if (creditTotal > salesValue + 0.01) return backWith(c, `/settlement/new?van=${vanId}&date=${date}`, 'err', 'Credit entries are more than net sales value.');
    const recovery = r2(recs.reduce((t, x) => t + x.amt, 0));
    const fuel = r2(num(b.fuel));
    const other = r2(num(b.other_expense));
    const expenses = r2(fuel + other);
    const cashSales = r2(salesValue - creditTotal);
    const prev = asg ? await salesmanOutstanding(c.env, asg.salesman_id) : 0;
    const totalReceivable = r2(cashSales + recovery + prev - expenses);
    const cashReceived = r2(num(b.cash_received));
    if (cashReceived < 0) return backWith(c, `/settlement/new?van=${vanId}&date=${date}`, 'err', 'Cash received cannot be negative.');
    const closing = r2(totalReceivable - cashReceived);
    const now = new Date().toISOString();

    const setlId = (await run(c.env, `INSERT INTO settlements (date, van_id, salesman_id, route_id, issuance_id, sales_value, cost_value, credit_sales, cash_sales, recovery, fuel, other_expense, expenses, prev_outstanding, total_receivable, cash_received, closing_balance, status, notes, created_by, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      date, vanId, asg?.salesman_id || iss.salesman_id, asg?.route_id || iss.route_id, iss.id, salesValue, 0, creditTotal, cashSales, recovery, fuel, other, expenses, prev, totalReceivable, cashReceived, closing, 'draft', b.notes || '', user.id, now)).meta.last_row_id;

    for (const r of rows) {
      await run(c.env, 'INSERT INTO settlement_items (settlement_id, product_id, issued_qty, remaining_qty, sold_qty, rate, cost_rate, sold_value) VALUES (?,?,?,?,?,?,?,?)',
        setlId, r.pid, r.issued, r.rem, r.sold, r.rate, r.cost, r.value);
      if (r.rem > 0) {
        await addStock(c.env, r.pid, 'van', vanId, -r.rem);
        await addStock(c.env, r.pid, 'warehouse', 1, r.rem);
      }
      if (r.sold > 0) await addStock(c.env, r.pid, 'van', vanId, -r.sold);
    }
    for (const cr of credits) await run(c.env, 'INSERT INTO settlement_credits (settlement_id, customer_id, amount) VALUES (?,?,?)', setlId, cr.cid, cr.amt);
    for (const rc of recs) await run(c.env, 'INSERT INTO settlement_recoveries (settlement_id, customer_id, amount) VALUES (?,?,?)', setlId, rc.cid, rc.amt);

    await logAction(c.env, user.id, user.username, 'settlement.create', `Settlement #${setlId} sales ${money(salesValue)}`);

    if (b.action === 'post') {
      const res = await postSettlement(c, setlId);
      if (res.error) return backWith(c, `/settlement/${setlId}`, 'err', res.error);
      return c.redirect(`/settlement/${setlId}?ok=${encodeURIComponent('Settlement posted. Ledgers and stock are updated.')}`);
    }
    return c.redirect(`/settlement/${setlId}?ok=${encodeURIComponent('Draft settlement saved. Review and post it.')}`);
  });

  app.post('/settlement/:id/post', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const id = num(c.req.param('id'));
    const res = await postSettlement(c, id);
    if (res.error) return backWith(c, `/settlement/${id}`, 'err', res.error);
    return backWith(c, `/settlement/${id}`, 'ok', 'Settlement posted. Customer and salesman ledgers are updated.');
  });

  app.post('/settlement/:id/delete', async (c) => {
    const denied = guard(c, ['admin']);
    if (denied) return denied;
    const id = num(c.req.param('id'));
    const s = await one(c.env, 'SELECT * FROM settlements WHERE id = ?', id);
    if (!s) return backWith(c, '/settlement', 'err', 'Settlement not found.');
    if (s.status === 'posted') return backWith(c, `/settlement/${id}`, 'err', 'Posted settlements cannot be deleted. Use a reversing entry.');
    const items = await q(c.env, 'SELECT * FROM settlement_items WHERE settlement_id = ?', id);
    for (const it of items) {
      const move = (num(it.sold_qty) + num(it.remaining_qty));
      if (move > 0) { await addStock(c.env, it.product_id, 'van', s.van_id, move); await addStock(c.env, it.product_id, 'warehouse', 1, -num(it.remaining_qty)); }
    }
    await run(c.env, 'DELETE FROM settlement_items WHERE settlement_id = ?', id);
    await run(c.env, 'DELETE FROM settlement_credits WHERE settlement_id = ?', id);
    await run(c.env, 'DELETE FROM settlement_recoveries WHERE settlement_id = ?', id);
    await run(c.env, 'DELETE FROM settlements WHERE id = ?', id);
    await logAction(c.env, c.get('user').id, c.get('user').username, 'settlement.delete', `Draft settlement #${id} deleted`);
    return backWith(c, '/settlement', 'ok', 'Draft settlement deleted and van stock restored.');
  });

  app.get('/settlement/:id', async (c) => {
    const user = c.get('user');
    const id = num(c.req.param('id'));
    const s = await one(c.env, `SELECT st.*, v.number, sm.name AS salesman, r.name AS route FROM settlements st
      LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id LEFT JOIN routes r ON r.id=st.route_id
      WHERE st.id = ?`, id);
    if (!s) return c.notFound();
    const items = await q(c.env, `SELECT si.*, p.name, p.sku FROM settlement_items si JOIN products p ON p.id=si.product_id WHERE si.settlement_id=? ORDER BY p.name`, id);
    const credits = await q(c.env, `SELECT sc.*, cu.name, cu.code FROM settlement_credits sc JOIN customers cu ON cu.id=sc.customer_id WHERE sc.settlement_id=? ORDER BY cu.name`, id);
    const recs = await q(c.env, `SELECT sr.*, cu.name, cu.code FROM settlement_recoveries sr JOIN customers cu ON cu.id=sr.customer_id WHERE sr.settlement_id=? ORDER BY cu.name`, id);
    const totalReceivable = r2(num(s.cash_sales) + num(s.recovery) + num(s.prev_outstanding) - num(s.expenses));

    return c.html(layout({
      user, active: '/settlement', title: 'Van Settlement Slip',
      subtitle: `STL-${String(s.id).padStart(4, '0')} · ${niceDate(s.date)} · ${s.number} · ${s.salesman || ''}`,
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions: html`<button class="btn" onclick="window.print()">Print Slip</button><a class="btn" href="/settlement">← Register</a>
        ${s.status === 'draft' && WRITE.includes(user.role) ? html`<form method="post" action="/settlement/${s.id}/post" style="display:inline"><button class="btn primary" type="submit">Post Settlement</button></form>` : ''}
        ${s.status === 'draft' && user.role === 'admin' ? html`<form method="post" action="/settlement/${s.id}/delete" style="display:inline"><button class="btn" type="submit">Delete Draft</button></form>` : ''}`.toString(),
      children: html`<div class="sheet">
        <div class="shead"><div><div class="brandline">Bilal Trader Distribution</div><h2>Van Settlement Slip</h2>
          <div class="small muted">Daily spot sales and cash settlement</div></div>
          <div style="text-align:right"><b>STL-${String(s.id).padStart(4, '0')}</b><div class="small muted">${niceDate(s.date)}</div>${statusBadge(s.status)}</div></div>
        <div class="kv">
          <div><span>Van Number</span><b>${s.number}</b></div><div><span>Salesman</span><b>${s.salesman || '-'}</b></div>
          <div><span>Route</span><b>${s.route || '-'}</b></div><div><span>Issuance Ref</span><b>ISS-${String(s.issuance_id).padStart(4, '0')}</b></div>
          <div><span>Opening Balance</span><b>${money(s.prev_outstanding)}</b></div>
        </div>
        <table class="table"><thead>${tableHead(['Product', ['Issued', 'num'], ['Remaining', 'num'], ['Sold', 'num'], ['Rate', 'num'], ['Value', 'num']])}</thead>
          <tbody>${items.length ? items.map((it) => html`<tr><td>${it.name}</td><td class="num mono">${amount(it.issued_qty)}</td>
            <td class="num mono">${amount(it.remaining_qty)}</td><td class="num mono">${amount(it.sold_qty)}</td>
            <td class="num mono">${amount(it.rate)}</td><td class="num mono">${amount(it.sold_value)}</td></tr>`) : emptyRow(6)}</tbody>
          <tfoot><tr><td colspan="5">Net Sales Value</td><td class="num mono">${money(s.sales_value)}</td></tr></tfoot></table>

        <div class="grid g2" style="margin-top:16px">
          <div>
            <h4 class="small" style="text-transform:uppercase;letter-spacing:.6px;color:var(--muted);margin-bottom:6px">Party-Wise Credit Sales</h4>
            <table class="table"><tbody>${credits.length ? credits.map((cr) => html`<tr><td>${cr.name}<div class="small muted">${cr.code}</div></td><td class="num mono">${money(cr.amount)}</td></tr>`) : html`<tr><td class="muted small">No credit sales</td><td></td></tr>`}
              <tr><td class="strong">Total Credit</td><td class="num mono strong">${money(s.credit_sales)}</td></tr></tbody></table>
            <h4 class="small" style="text-transform:uppercase;letter-spacing:.6px;color:var(--muted);margin:14px 0 6px">Customer-Wise Recovery</h4>
            <table class="table"><tbody>${recs.length ? recs.map((rc) => html`<tr><td>${rc.name}<div class="small muted">${rc.code}</div></td><td class="num mono">${money(rc.amount)}</td></tr>`) : html`<tr><td class="muted small">No recovery</td><td></td></tr>`}
              <tr><td class="strong">Total Recovery</td><td class="num mono strong">${money(s.recovery)}</td></tr></tbody></table>
          </div>
          <div>
            <h4 class="small" style="text-transform:uppercase;letter-spacing:.6px;color:var(--muted);margin-bottom:6px">Settlement Calculation</h4>
            <div class="kv" style="grid-template-columns:1fr">
              <div><span>Net Sales</span><b>${money(s.sales_value)}</b></div>
              <div><span>Credit Sales</span><b>${money(s.credit_sales)}</b></div>
              <div><span>Cash Sales</span><b>${money(s.cash_sales)}</b></div>
              <div><span>Recovery</span><b>${money(s.recovery)}</b></div>
              <div><span>Expenses (Fuel ${money(s.fuel)} + Other ${money(s.other_expense)})</span><b>${money(s.expenses)}</b></div>
              <div><span>Previous Outstanding (Opening Balance)</span><b>${money(s.prev_outstanding)}</b></div>
              <div style="border-top:2px solid var(--ink);padding-top:6px"><span><b>Total Receivable</b></span><b>${money(totalReceivable)}</b></div>
              <div><span>Cash Received</span><b>${money(s.cash_received)}</b></div>
              <div><span><b>${num(s.closing_balance) >= 0 ? 'Closing Balance (Short)' : 'Excess Cash'}</b></span><b style="color:${num(s.closing_balance) > 0 ? 'var(--red)' : 'var(--green)'}">${money(Math.abs(num(s.closing_balance)))}</b></div>
            </div>
            ${s.notes ? html`<div class="small muted" style="margin-top:10px">Remarks: ${s.notes}</div>` : ''}
            ${s.status === 'posted' ? html`<div class="small muted" style="margin-top:10px">Posted on ${new Date(s.posted_at).toLocaleString('en-GB', { timeZone: 'Asia/Karachi' })} PKT. Ledgers updated.</div>` : html`<div class="small muted" style="margin-top:10px">Draft. Not yet posted to accounts.</div>`}
          </div>
        </div>
        <div class="signrow"><div>Salesman Signature</div><div>Cashier</div><div>Manager / Admin</div></div>
      </div>`,
    }));
  });

  // ---------- API: settlement list ----------
  app.get('/api/settlement', async (c) => {
    const user = c.get('user');
    const from = c.req.query('from') || todayPK();
    const to = c.req.query('to') || todayPK();
    const list = await q(c.env, `SELECT st.*, v.number, s.name AS salesman, r.name AS route,
        (SELECT COUNT(*) FROM settlement_credits x WHERE x.settlement_id=st.id) AS credit_parties
      FROM settlements st LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen s ON s.id=st.salesman_id
      LEFT JOIN routes r ON r.id=st.route_id WHERE st.date BETWEEN ? AND ? ORDER BY st.date DESC, st.id DESC`, from, to);
    return c.json({ from, to, settlements: list });
  });
}

async function pendingVans(env, date) {
  const rows = await q(env, `SELECT i.van_id, i.total_value, v.number, s.name AS salesman,
      EXISTS(SELECT 1 FROM settlements st WHERE st.issuance_id=i.id) AS settled
    FROM issuances i LEFT JOIN vans v ON v.id=i.van_id LEFT JOIN salesmen s ON s.id=i.salesman_id
    WHERE i.date=? ORDER BY v.number`, date);
  if (!rows.length) return html`<div class="empty">No issuance for ${niceDate(date)}. Create morning issuance first.</div>`;
  return html`<table class="table"><thead>${tableHead(['Van', 'Salesman', ['Issued', 'num'], 'Status', ''])}</thead>
  <tbody>${rows.map((r) => html`<tr><td><b>${r.number}</b></td><td>${r.salesman || '-'}</td><td class="num mono">${money(r.total_value)}</td>
    <td>${r.settled ? badge('Settled', 'ok') : badge('Pending', 'warn')}</td>
    <td><a class="btn sm" href="/settlement/new?van=${r.van_id}&date=${date}">${r.settled ? 'View' : 'Settle'}</a></td></tr>`)}</tbody></table>`;
}
