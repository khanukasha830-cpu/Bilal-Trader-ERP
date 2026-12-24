import { html, raw } from 'hono/html';
import { q, one, run, r2, postJournal, addStock, logAction, todayPK, partyBalance, stockValue, salesmanOutstanding } from '../db.js';
import { num, money, amount, niceDate, assignmentFor, getIssuance, nextNo, backWith } from '../lib.js';
import { layout, card, stat, field, selectField, badge, tableHead, emptyRow, statusBadge, flowBar, iconSvg } from '../ui.js';

const WRITE = ['admin', 'manager'];
const guard = (c, roles = WRITE) => (roles.includes(c.get('user').role) ? null : c.text('You do not have permission for this action.', 403));

export function operationRoutes(app) {
  // ---------------- MORNING STOCK ISSUANCE ----------------
  app.get('/issuance', async (c) => {
    const user = c.get('user');
    const date = c.req.query('date') || todayPK();
    const vans = await q(c.env, 'SELECT * FROM vans WHERE active = 1 ORDER BY number');
    const selectedVan = num(c.req.query('van')) || vans[0]?.id || 0;
    const asg = selectedVan ? await assignmentFor(c.env, date, selectedVan) : null;
    const pendingClosing = asg?.salesman_id ? await salesmanOutstanding(c.env, asg.salesman_id) : 0;
    const products = await q(c.env, `SELECT p.*, COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) AS wh
      FROM products p WHERE p.active = 1 ORDER BY p.name`);
    const existing = selectedVan ? await getIssuance(c.env, date, selectedVan) : null;
    const list = await q(c.env, `SELECT i.*, v.number, s.name AS salesman, r.name AS route,
        (SELECT COUNT(*) FROM issuance_items ii WHERE ii.issuance_id = i.id) AS lines,
        (SELECT CASE WHEN EXISTS(SELECT 1 FROM settlements st WHERE st.issuance_id = i.id) THEN 1 ELSE 0 END) AS settled
      FROM issuances i LEFT JOIN vans v ON v.id=i.van_id LEFT JOIN salesmen s ON s.id=i.salesman_id LEFT JOIN routes r ON r.id=i.route_id
      WHERE i.date = ? ORDER BY v.number`, date);

    const lines = products.map((p) => html`<tr>
      <td class="mono">${p.sku}</td>
      <td>${p.name}</td>
      <td class="num mono">${amount(p.wh)}</td>
      <td><input type="number" min="0" step="1" name="qty[${p.id}]" value="0" class="qtyin" data-pid="${p.id}" /></td>
      <td><input type="number" min="0" step="0.01" name="rate[${p.id}]" value="${p.sale_rate}" class="ratein" data-pid="${p.id}" readonly title="Rate is locked from the product selling rate" /></td>
      <td class="num mono" id="val_${p.id}">0</td>
    </tr>`);

    const pfField = (label, inner, req = false) => html`<div class="pf-field"><label>${label}${req ? raw('<i>*</i>') : ''}</label>${inner}</div>`;
    const whs = await q(c.env, 'SELECT id, name FROM warehouses');

    const topBar = html`
      <div class="pf-row r1" style="grid-template-columns:repeat(5,minmax(0,1fr))">
        ${pfField('Van', html`<select class="control" name="van_pick" id="van_pick">${vans.map((v) => html`<option value="${v.id}" ${v.id === selectedVan ? raw('selected') : ''}>${v.number}</option>`)}</select>`)}
        ${pfField('Date', html`<input class="control" type="date" name="date_pick" id="date_pick" value="${date}" />`)}
        ${pfField('Salesman', html`<input class="control locked" type="text" name="salesman_name" value="${asg?.salesman_name || ''}" readonly />`)}
        ${pfField('Route', html`<input class="control locked" type="text" name="route_name" value="${asg?.route_name || ''}" readonly />`)}
        ${pfField('Warehouse', html`<select class="control" name="warehouse_id" form="issForm">${whs.map((w) => html`<option value="${w.id}" ${String(w.id) === '1' ? raw('selected') : ''}>${w.name}</option>`)}</select>`)}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;margin:0 0 12px;background:#faf5f6;border:1px solid #efdee1;border-radius:8px;font-size:13px">
        <span>Pending Closing Balance</span>
        <b class="mono" style="color:${pendingClosing > 0 ? 'var(--red)' : 'inherit'}">${money(pendingClosing)}</b>
      </div>`;

    const form = existing
      ? html`${topBar}<div class="msg ok">Stock already issued to this van for ${niceDate(date)} (Slip ${existing.id}). Duplicate issuance is blocked.</div>
        <div class="rowline"><a class="btn primary" href="/issuance/${existing.id}">View Issuance Slip</a>
        ${existing.warehouse_id ? html`<a class="btn" href="/settlement/new?van=${selectedVan}&date=${date}">Go to Van Settlement</a>` : ''}</div>`
      : html`${topBar}<form method="post" action="/issuance" id="issForm">
        <input type="hidden" name="date" value="${date}" />
        <input type="hidden" name="van_id" value="${selectedVan}" />
        <div class="table-wrap"><table class="table items" id="issTable"><thead>${tableHead(['SKU', 'Product', ['Available Stock', 'num'], 'Issue Qty', ['Rate (Rs)', 'num'], ['Amount (Rs)', 'num']])}</thead>
          <tbody>${lines}</tbody></table></div>
        <div class="form-footer">
          <span class="small muted">One issuance slip per van per day. Rates are locked from the product selling rate.</span>
          <div class="rowline" style="gap:14px">
            <span style="font-size:13px;color:#6b5862">Total Issuance Value: <b id="issTotal" class="mono" style="color:var(--wine)">Rs 0</b></span>
            <button class="primary recv-btn" type="submit">${raw(iconSvg('issuance'))} Generate issuance slip</button>
          </div>
        </div>
      </form>`;

    const listRows = list.map((i) => html`<tr><td><b>${i.number}</b></td><td>${i.salesman || '-'}</td><td>${i.route || '-'}</td>
      <td class="num">${i.lines}</td><td class="num mono">${money(i.total_value)}</td>
      <td>${i.settled ? badge('Settled', 'ok round') : badge('Pending', 'warn round')}</td>
      <td><a class="btn sm" href="/issuance/${i.id}">Slip</a> <a class="btn sm" href="/settlement/new?van=${i.van_id}&date=${i.date}">Settle</a></td></tr>`);

    const transferPanel = html`<section class="panel purchase-panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('truck'))}</div><div><h2>Van-Wise Stock Transfer Record · ${niceDate(date)}</h2><p>Issued slips for the selected date</p></div></div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['Van', 'Salesman', 'Route', ['Lines', 'num'], ['Value', 'num'], 'Status', ''])}</thead>
        <tbody>${listRows.length ? listRows : html`<tr><td colspan="7"><div class="empty-state">${raw(iconSvg('truck'))}<b>No records found.</b><span>No issuance for this date.</span></div></td></tr>`}</tbody></table></div>
      <div class="catfoot">${listRows.length ? `Showing 1–${listRows.length} of ${listRows.length} slips` : 'No issuance for this date.'}</div>
    </section>`;

    return c.html(layout({
      user, active: '/issuance', title: 'Morning Stock Issuance',
      subtitle: 'Load vans with stock and generate the issuance slip',
      hero: true, heroIcon: 'issuance',
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`
        ${flowBar('/issuance')}
        <div class="grid g4" style="margin-bottom:16px">
          ${stat('Vans Issued Today', String(list.length) + ' / ' + vans.length, '', '')}
          ${stat('Stock Issued Value', money(list.reduce((t, x) => t + num(x.total_value), 0)), '', 'blue')}
          ${stat('Warehouse Stock', money(await stockValue(c.env, 'warehouse', 1)), '', 'green')}
          ${stat('Pending Settlements', String(list.filter((x) => !x.settled).length), '', 'red')}
        </div>
        <section class="panel">
          <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('issuance'))}</div><div><h2>Stock Issuance Slip Creation</h2><p>Quantities are checked against warehouse stock · rates are locked</p></div></div>
          ${form}
        </section>
        ${transferPanel}
        <script>
        function recalcIssue(){
          var total = 0;
          document.querySelectorAll('.qtyin').forEach(function(inp){
            var pid = inp.dataset.pid;
            var r = document.querySelector('.ratein[data-pid="'+pid+'"]');
            var v = (parseFloat(inp.value)||0) * (parseFloat(r.value)||0);
            document.getElementById('val_'+pid).textContent = fmt(v);
            total += v;
          });
          document.getElementById('issTotal').textContent = 'Rs ' + fmt(total);
        }
        document.querySelectorAll('.qtyin,.ratein').forEach(function(i){ i.addEventListener('input', recalcIssue); });
        var vp = document.querySelector('select[name="van_pick"]');
        if(vp) vp.addEventListener('change', function(){ var u = new URL(location.href); u.searchParams.set('van', vp.value); if(document.getElementById('date_pick')) u.searchParams.set('date', document.getElementById('date_pick').value); location.href = u.toString(); });
        var dp = document.getElementById('date_pick');
        if(dp) dp.addEventListener('change', function(){ var u = new URL(location.href); u.searchParams.set('date', dp.value); if(vp) u.searchParams.set('van', vp.value); location.href = u.toString(); });
        window.addEventListener('DOMContentLoaded', recalcIssue);
        </script>`,
    }));
  });

  app.post('/issuance', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const date = String(b.date || todayPK());
    const vanId = num(b.van_id);
    const whId = num(b.warehouse_id, 1);
    if (!vanId) return backWith(c, '/issuance', 'err', 'Select a van.');
    const dup = await one(c.env, 'SELECT id FROM issuances WHERE date = ? AND van_id = ?', date, vanId);
    if (dup) return backWith(c, `/issuance?van=${vanId}&date=${date}`, 'err', 'Stock is already issued to this van for this date.');
    const asg = await assignmentFor(c.env, date, vanId);
    if (!asg) return backWith(c, `/issuance?van=${vanId}&date=${date}`, 'err', 'Assign a salesman and route to this van first.');

    const rows = [];
    for (const key of Object.keys(b)) {
      const m = key.match(/^qty\[(\d+)\]$/);
      if (!m) continue;
      const pid = num(m[1]);
      const qn = num(b[`qty[${pid}]`]);
      if (qn <= 0) continue;
      const prod = await one(c.env, 'SELECT * FROM products WHERE id = ?', pid);
      if (!prod) continue;
      const available = num((await one(c.env, `SELECT qty FROM stock WHERE product_id=? AND loc_type='warehouse' AND loc_id=?`, pid, whId))?.qty);
      if (qn > available) return backWith(c, `/issuance?van=${vanId}&date=${date}`, 'err', `Not enough stock for ${prod.name}. Available: ${available}.`);
      // Rate is locked: always use the product selling rate, not the posted value.
      rows.push({ pid, qn, rate: num(prod.sale_rate), cost: num(prod.purchase_rate), name: prod.name });
    }
    if (!rows.length) return backWith(c, `/issuance?van=${vanId}&date=${date}`, 'err', 'Enter at least one product quantity.');

    const totalValue = r2(rows.reduce((t, r) => t + r.qn * r.rate, 0));
    const totalQty = r2(rows.reduce((t, r) => t + r.qn, 0));
    const costValue = r2(rows.reduce((t, r) => t + r.qn * r.cost, 0));
    const now = new Date().toISOString();
    const issId = (await run(c.env, 'INSERT INTO issuances (date, van_id, salesman_id, route_id, warehouse_id, total_value, total_qty, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      date, vanId, asg.salesman_id, asg.route_id, whId, totalValue, totalQty, '', c.get('user').id, now)).meta.last_row_id;

    for (const r of rows) {
      await run(c.env, 'INSERT INTO issuance_items (issuance_id, product_id, qty, rate, value) VALUES (?,?,?,?,?)', issId, r.pid, r.qn, r.rate, r2(r.qn * r.rate));
      await addStock(c.env, r.pid, 'warehouse', whId, -r.qn);
      await addStock(c.env, r.pid, 'van', vanId, r.qn);
      await run(c.env, `INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        date, r.pid, 'warehouse', whId, -r.qn, r.cost, r2(r.qn * r.cost), 'issuance', 'issuance', issId, 'Issued to van', c.get('user').id, now);
      await run(c.env, `INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        date, r.pid, 'van', vanId, r.qn, r.cost, r2(r.qn * r.cost), 'issuance', 'issuance', issId, 'Loaded from warehouse', c.get('user').id, now);
    }
    await postJournal(c.env, {
      date, refType: 'issuance', refId: issId, narration: `Morning stock issuance - issuance #${issId}`,
      lines: [
        { account: '1150', partyType: 'van', partyId: vanId, debit: costValue },
        { account: '1200', credit: costValue },
      ], userId: c.get('user').id,
    });
    await logAction(c.env, c.get('user').id, c.get('user').username, 'issuance.create', `Slip #${issId} value ${money(totalValue)}`);
    return c.redirect(`/issuance/${issId}?ok=${encodeURIComponent('Issuance slip generated.')}`);
  });

  app.get('/issuance/:id', async (c) => {
    const user = c.get('user');
    const id = num(c.req.param('id'));
    const iss = await one(c.env, `SELECT i.*, v.number, s.name AS salesman, r.name AS route, w.name AS warehouse FROM issuances i
      LEFT JOIN vans v ON v.id=i.van_id LEFT JOIN salesmen s ON s.id=i.salesman_id LEFT JOIN routes r ON r.id=i.route_id
      LEFT JOIN warehouses w ON w.id=i.warehouse_id WHERE i.id = ?`, id);
    if (!iss) return c.notFound();
    const items = await q(c.env, 'SELECT ii.*, p.name, p.sku, p.pack_size FROM issuance_items ii JOIN products p ON p.id=ii.product_id WHERE ii.issuance_id=? ORDER BY p.name', id);
    const settle = await one(c.env, 'SELECT id FROM settlements WHERE issuance_id = ?', id);
    const pendingClosing = iss.salesman_id ? await salesmanOutstanding(c.env, iss.salesman_id) : 0;

    return c.html(layout({
      user, active: '/issuance', title: 'Stock Issuance Slip', subtitle: `Slip #ISS-${String(iss.id).padStart(4, '0')} · ${niceDate(iss.date)}`,
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions: html`<button class="btn" onclick="window.print()">Print Slip</button><a class="btn" href="/issuance">← Issuance</a>${settle ? html`<a class="btn primary" href="/settlement/${settle.id}">Settlement</a>` : html`<a class="btn primary" href="/settlement/new?van=${iss.van_id}&date=${iss.date}">Settle This Van</a>`}`.toString(),
      children: html`<div class="sheet">
        <div class="shead"><div><div class="brandline">Bilal Trader Distribution</div><h2>Morning Stock Issuance Slip</h2>
          <div class="small muted">Spot Sales &amp; Van Settlement System</div></div>
          <div style="text-align:right"><b>ISS-${String(iss.id).padStart(4, '0')}</b><div class="small muted">${niceDate(iss.date)}</div></div></div>
        <div class="kv">
          <div><span>Van Number</span><b>${iss.number}</b></div><div><span>Salesman</span><b>${iss.salesman || '-'}</b></div>
          <div><span>Route</span><b>${iss.route || '-'}</b></div><div><span>Warehouse</span><b>${iss.warehouse || '-'}</b></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;margin:10px 0 12px;background:#faf5f6;border:1px solid #efdee1;border-radius:8px;font-size:13px">
          <span>Pending Closing Balance</span>
          <b class="mono" style="color:${pendingClosing > 0 ? 'var(--red)' : 'inherit'}">${money(pendingClosing)}</b>
        </div>
        <table class="table"><thead>${tableHead(['#', 'Product', 'SKU', ['Qty', 'num'], ['Rate', 'num'], ['Value', 'num']])}</thead>
          <tbody>${items.map((it, i) => html`<tr><td>${i + 1}</td><td>${it.name}</td><td class="mono small">${it.sku}</td>
            <td class="num mono">${amount(it.qty)}</td><td class="num mono">${amount(it.rate)}</td><td class="num mono">${amount(it.value)}</td></tr>`)}</tbody>
          <tfoot><tr><td colspan="3">Total</td><td class="num mono">${amount(iss.total_qty)}</td><td></td><td class="num mono">${money(iss.total_value)}</td></tr></tfoot></table>
        <div class="small muted" style="margin-top:10px">Stock is transferred from the warehouse to the van at cost. Sales value above is at selling rate.</div>
        <div class="signrow"><div>Salesman Signature</div><div>Store Keeper</div><div>Manager</div></div>
      </div>`,
    }));
  });

  // ---------------- COUNTER SALES / POS ----------------
  app.get('/pos', async (c) => {
    const user = c.get('user');
    const today = todayPK();
    const customers = await q(c.env, `SELECT cu.id, cu.code, cu.name, cu.discount_pct, cu.credit_limit,
        COALESCE((SELECT SUM(debit-credit) FROM journal_lines WHERE account_code='1100' AND party_type='customer' AND party_id=cu.id),0) AS balance
      FROM customers cu WHERE cu.active=1 ORDER BY cu.name`);
    const products = await q(c.env, `SELECT p.*, COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) AS wh
      FROM products p WHERE p.active=1 ORDER BY p.name`);
    const vans = await q(c.env, 'SELECT * FROM vans WHERE active=1 ORDER BY number');
    const recent = await q(c.env, `SELECT s.*, cu.name AS customer FROM sales s LEFT JOIN customers cu ON cu.id=s.customer_id
      ORDER BY s.id DESC LIMIT 12`);

    const pfField = (label, inner, req = false) => html`<div class="pf-field"><label>${label}${req ? raw('<i>*</i>') : ''}</label>${inner}</div>`;

    return c.html(layout({
      user, active: '/pos', title: 'Counter Sales / POS',
      subtitle: 'Cash and credit invoices with automatic stock and ledger update',
      hero: true, heroIcon: 'pos',
      actions: html`<a class="btn primary" href="/pos">${raw(iconSvg('plus'))} New Sale</a>`.toString(),
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`${flowBar('/pos')}
      <form method="post" action="/pos" id="posForm">
        <div class="grid g23">
          <div class="grid">
            <section class="panel">
              <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('pos'))}</div><div><h2>Invoice Items</h2><p>Add products to create invoice</p></div></div>
              <div class="table-wrap"><table class="table items" id="posTable">
                <thead>${tableHead(['Product', ['Available', 'num'], 'Qty', 'Rate', 'Disc %', ['Amount', 'num'], ''])}</thead>
                <tbody id="posBody">
                  <tr>
                    <td><select name="items[0][product_id]" onchange="pickProduct(this)" class="pselect">
                      ${products.map((p) => html`<option value="${p.id}" data-rate="${p.sale_rate}" data-stock="${p.wh}">${p.name} (${p.sku})</option>`)}
                    </select></td>
                    <td class="num mono stockcell"><span class="stockpill">${amount(products[0]?.wh || 0)}</span></td>
                    <td><input type="number" min="0" step="1" name="items[0][qty]" value="1" class="qin" /></td>
                    <td><input type="number" min="0" step="0.01" name="items[0][rate]" value="${products[0]?.sale_rate || 0}" class="rin" /></td>
                    <td><input type="number" min="0" step="0.01" name="items[0][disc]" value="0" class="din" /></td>
                    <td class="num mono amtcell">0</td>
                    <td><button type="button" class="line-remove" title="Remove line" aria-label="Remove line" onclick="removeRow(this);recalcPos()">×</button></td>
                  </tr>
                </tbody></table></div>
              <div class="rowline" style="margin-top:14px"><button type="button" class="soft-btn pos-add" onclick="addPosRow()">${raw(iconSvg('plus'))} Add Product</button></div>
              <template id="posRow"><tr>
                <td><select name="items[__i__][product_id]" onchange="pickProduct(this)" class="pselect">
                  ${products.map((p) => html`<option value="${p.id}" data-rate="${p.sale_rate}" data-stock="${p.wh}">${p.name} (${p.sku})</option>`)}
                </select></td>
                <td class="num mono stockcell"><span class="stockpill">0</span></td>
                <td><input type="number" min="0" step="1" name="items[__i__][qty]" value="1" class="qin" /></td>
                <td><input type="number" min="0" step="0.01" name="items[__i__][rate]" value="0" class="rin" /></td>
                <td><input type="number" min="0" step="0.01" name="items[__i__][disc]" value="0" class="din" /></td>
                <td class="num mono amtcell">0</td>
                <td><button type="button" class="line-remove" title="Remove line" aria-label="Remove line" onclick="removeRow(this);recalcPos()">×</button></td></tr></template>
            </section>
            <section class="panel purchase-panel">
              <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('recovery'))}</div><div><h2>Recent Counter Invoices</h2><p>Latest counter sales records</p></div></div>
              <div class="table-wrap"><table class="table"><thead>${tableHead(['Invoice', 'Customer', ['Total', 'num'], ['Credit', 'num'], 'Date'])}</thead>
                <tbody>${recent.length ? recent.map((s) => html`<tr><td><a class="mono strong" href="/pos/receipt/${s.id}">${s.invoice_no}</a></td><td>${s.customer || 'Walk-in'}</td>
                  <td class="num mono">${money(s.total)}</td><td class="num mono">${money(s.credit)}</td><td class="small muted">${niceDate(s.date)}</td></tr>`) : html`<tr><td colspan="5"><div class="empty-state">${raw(iconSvg('receipt'))}<b>No records found.</b><span>Counter sale invoices will appear here.</span></div></td></tr>`}</tbody></table></div>
            </section>
          </div>
          <div class="grid">
            <section class="panel">
              <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('accounts'))}</div><div><h2>Customer &amp; Payment</h2><p>Credit sales check the customer credit limit</p></div></div>
              <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:14px">
                ${pfField('Customer / Party', html`<select class="control" name="customer_id"><option value="">Walk-in cash customer</option>${customers.map((cu) => html`<option value="${cu.id}">${cu.name} (${cu.code})</option>`)}</select>`)}
              </div>
              <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:14px">
                ${pfField('Date', html`<input class="control" type="date" name="date" id="date" value="${today}" required />`, true)}
              </div>
              <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:14px">
                ${pfField('Sell From', html`<select class="control" name="loc"><option value="warehouse">Warehouse</option><option value="van">Van / Salesman stock</option></select>`)}
              </div>
              <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:14px">
                ${pfField('Van (if selling from van)', html`<select class="control" name="van_id"><option value="">-</option>${vans.map((v) => html`<option value="${v.id}">${v.number}</option>`)}</select>`)}
              </div>
              <div class="pf-row r1" style="grid-template-columns:1fr 1fr;margin-bottom:14px">
                ${pfField('Bill Discount (Rs)', html`<input class="control" type="number" step="0.01" min="0" name="bill_discount" id="bill_discount" value="0" />`)}
                ${pfField('Paid Now (Rs)', html`<input class="control" type="number" step="0.01" min="0" name="paid" id="paid" value="0" />`)}
              </div>
              <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:14px">
                ${pfField('Payment Mode', html`<select class="control" name="payment_mode"><option value="cash">Cash</option><option value="bank">Bank / Online</option></select>`)}
              </div>
              <div class="pos-sum">
                <div><span>Subtotal</span><b id="posSub">Rs 0</b></div>
                <div><span>Item Discount</span><b id="posItemDisc">Rs 0</b></div>
                <div><span>Bill Discount</span><b id="posBillDisc">Rs 0</b></div>
                <div><span>Net Total</span><b id="posTotal">Rs 0</b></div>
                <div><span>Paid</span><b id="posPaid">Rs 0</b></div>
                <div><span>Credit (Receivable)</span><b id="posCredit" style="color:var(--red)">Rs 0</b></div>
              </div>
              <div class="small muted" id="creditWarn" style="margin-bottom:12px"></div>
              <button class="primary recv-btn" type="submit" style="width:100%;justify-content:center">${raw(iconSvg('receipt'))} Save Invoice &amp; Generate Receipt</button>
            </section>
          </div>
        </div>
        <script>
        var CUST = ${raw(JSON.stringify(customers.map((cu) => ({ id: cu.id, bal: num(cu.balance), lim: num(cu.credit_limit), disc: num(cu.discount_pct) }))).replaceAll('<', '\\u003c'))};
        function pickProduct(sel){
          var tr = sel.closest('tr'); var o = sel.options[sel.selectedIndex];
          tr.querySelector('.rin').value = o.dataset.rate;
          tr.querySelector('.stockpill').textContent = fmt(parseFloat(o.dataset.stock)||0);
          recalcPos();
        }
        function addPosRow(){
          var tpl = document.getElementById('posRow'); var body = document.getElementById('posBody');
          var n = body.querySelectorAll('tr').length; var frag = tpl.content.cloneNode(true);
          frag.querySelectorAll('[name]').forEach(function(el){ el.name = el.name.replaceAll('__i__', n); });
          body.appendChild(frag); recalcPos();
        }
        function recalcPos(){
          var sub = 0, itemDisc = 0;
          document.querySelectorAll('#posBody tr').forEach(function(tr){
            var q = parseFloat(tr.querySelector('.qin').value)||0;
            var r = parseFloat(tr.querySelector('.rin').value)||0;
            var d = parseFloat(tr.querySelector('.din').value)||0;
            var amt = q*r*(1-d/100);
            var base = q*r;
            tr.querySelector('.amtcell').textContent = fmt(amt);
            sub += base; itemDisc += (base-amt);
          });
          var bill = nval('bill_discount');
          var total = Math.max(0, sub - itemDisc - bill);
          var paid = nval('paid');
          var credit = Math.max(0, total - paid);
          document.getElementById('posSub').textContent = 'Rs ' + fmt(sub);
          document.getElementById('posItemDisc').textContent = 'Rs ' + fmt(itemDisc);
          document.getElementById('posBillDisc').textContent = 'Rs ' + fmt(bill);
          document.getElementById('posTotal').textContent = 'Rs ' + fmt(total);
          document.getElementById('posPaid').textContent = 'Rs ' + fmt(paid);
          document.getElementById('posCredit').textContent = 'Rs ' + fmt(credit);
          var sel = document.querySelector('select[name="customer_id"]');
          var cu = sel && sel.value ? CUST.find(function(x){ return String(x.id) === sel.value; }) : null;
          var warn = document.getElementById('creditWarn');
          if(cu && cu.lim > 0 && credit > 0 && (cu.bal + credit) > cu.lim){ warn.textContent = 'Credit limit crossed: outstanding ' + fmt(cu.bal) + ' + this bill ' + fmt(credit) + ' is above limit ' + fmt(cu.lim) + '.'; warn.style.color = '#a52c43'; }
          else { warn.textContent = cu ? ('Current outstanding: Rs ' + fmt(cu.bal) + (cu.lim ? ' · Limit: Rs ' + fmt(cu.lim) : ' · No credit limit')) : ''; warn.style.color = ''; }
        }
        document.addEventListener('input', function(e){ if(e.target.closest('#posForm')) recalcPos(); });
        var cs = document.querySelector('select[name="customer_id"]');
        if(cs) cs.addEventListener('change', function(){
          var cu = cs.value ? CUST.find(function(x){ return String(x.id) === cs.value; }) : null;
          if(cu && cu.disc > 0){ document.querySelectorAll('#posBody .din').forEach(function(i){ i.value = cu.disc; }); }
          recalcPos();
        });
        recalcPos();
        </script>`,
    }));
  });

  app.post('/pos', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const date = String(b.date || todayPK());
    const customerId = num(b.customer_id) || null;
    const locType = b.loc === 'van' ? 'van' : 'warehouse';
    const locId = locType === 'van' ? num(b.van_id) : 1;
    if (locType === 'van' && !locId) return backWith(c, '/pos', 'err', 'Select the van you are selling from.');

    const rows = [];
    for (const key of Object.keys(b)) {
      const m = key.match(/^items\[(\d+)\]\[product_id\]$/);
      if (!m) continue;
      const i = m[1];
      const pid = num(b[`items[${i}][product_id]`]);
      const qn = num(b[`items[${i}][qty]`]);
      const rate = num(b[`items[${i}][rate]`]);
      const disc = num(b[`items[${i}][disc]`]);
      if (!pid || qn <= 0) continue;
      const prod = await one(c.env, 'SELECT * FROM products WHERE id = ?', pid);
      if (!prod) continue;
      const available = num((await one(c.env, 'SELECT qty FROM stock WHERE product_id=? AND loc_type=? AND loc_id=?', pid, locType, locId))?.qty);
      if (qn > available) return backWith(c, '/pos', 'err', `Not enough stock for ${prod.name}. Available ${available}.`);
      rows.push({ pid, qn, rate, disc, cost: num(prod.purchase_rate), name: prod.name, base: r2(qn * rate) });
    }
    if (!rows.length) return backWith(c, '/pos', 'err', 'Add at least one product.');

    const subtotal = r2(rows.reduce((t, r) => t + r.base, 0));
    const itemDiscount = r2(rows.reduce((t, r) => t + r.base * (r.disc / 100), 0));
    const billDiscount = r2(num(b.bill_discount));
    const discount = r2(itemDiscount + billDiscount);
    const total = r2(Math.max(0, subtotal - discount));
    const paid = Math.min(r2(num(b.paid)), total);
    const credit = r2(total - paid);
    const mode = b.payment_mode === 'bank' ? 'bank' : 'cash';

    if (credit > 0 && !customerId) return backWith(c, '/pos', 'err', 'Select a customer for a credit sale.');
    if (customerId) {
      const cu = await one(c.env, 'SELECT * FROM customers WHERE id = ?', customerId);
      if (!cu) return backWith(c, '/pos', 'err', 'Customer not found.');
      const bal = await partyBalance(c.env, '1100', 'customer', customerId);
      if (credit > 0 && num(cu.credit_limit) > 0 && bal + credit > num(cu.credit_limit) && !b.override_limit) {
        return backWith(c, '/pos', 'err', `Credit limit exceeded for ${cu.name}. Outstanding ${money(bal)}, limit ${money(cu.credit_limit)}.`);
      }
    }

    const invoiceNo = await nextNo(c.env, 'sales', 'INV', date);
    const saleId = (await run(c.env, `INSERT INTO sales (date, invoice_no, customer_id, channel, subtotal, discount, total, paid, credit, payment_mode, loc_type, loc_id, created_by, created_at, note)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      date, invoiceNo, customerId, 'counter', subtotal, discount, total, paid, credit, mode, locType, locId, c.get('user').id, new Date().toISOString(), b.note || '')).meta.last_row_id;

    let costTotal = 0;
    for (const r of rows) {
      const lineTotal = r2(r.base * (1 - r.disc / 100));
      await run(c.env, 'INSERT INTO sale_items (sale_id, product_id, qty, rate, amount, cost_rate) VALUES (?,?,?,?,?,?)',
        saleId, r.pid, r.qn, r.rate, lineTotal, r.cost);
      await addStock(c.env, r.pid, locType, locId, -r.qn);
      await run(c.env, `INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        date, r.pid, locType, locId, -r.qn, r.cost, r2(r.qn * r.cost), 'sale', 'sale', saleId, invoiceNo, c.get('user').id, new Date().toISOString());
      costTotal += r2(r.qn * r.cost);
    }
    const lines = [];
    if (paid > 0) lines.push({ account: mode === 'bank' ? '1010' : '1000', debit: paid });
    if (credit > 0) lines.push({ account: '1100', partyType: 'customer', partyId: customerId, debit: credit });
    if (discount > 0) lines.push({ account: '4010', debit: discount });
    lines.push({ account: '4000', credit: subtotal });
    lines.push({ account: '5000', debit: r2(costTotal) });
    lines.push({ account: locType === 'van' ? '1150' : '1200', partyType: locType === 'van' ? 'van' : null, partyId: locType === 'van' ? locId : null, credit: r2(costTotal) });
    await postJournal(c.env, { date, refType: 'sale', refId: saleId, narration: `Counter sale ${invoiceNo}`, lines, userId: c.get('user').id });
    await logAction(c.env, c.get('user').id, c.get('user').username, 'pos.sale', `${invoiceNo} ${money(total)}`);
    return c.redirect(`/pos/receipt/${saleId}?ok=${encodeURIComponent('Invoice saved and stock deducted.')}`);
  });

  app.get('/pos/receipt/:id', async (c) => {
    const user = c.get('user');
    const id = num(c.req.param('id'));
    const sale = await one(c.env, `SELECT s.*, cu.name AS customer, cu.phone, cu.address FROM sales s LEFT JOIN customers cu ON cu.id=s.customer_id WHERE s.id=?`, id);
    if (!sale) return c.notFound();
    const items = await q(c.env, 'SELECT si.*, p.name, p.sku FROM sale_items si JOIN products p ON p.id=si.product_id WHERE si.sale_id=?', id);
    return c.html(layout({
      user, active: '/pos', title: 'Sales Receipt', subtitle: sale.invoice_no,
      ok: c.req.query('ok'),
      actions: html`<button class="btn" onclick="window.print()">Print Receipt</button><a class="btn primary" href="/pos">New Sale</a>`.toString(),
      children: html`<div class="sheet">
        <div class="shead"><div><div class="brandline">Bilal Trader Distribution</div><h2>Cash / Credit Memo</h2><div class="small muted">Counter Sales Receipt</div></div>
          <div style="text-align:right"><b>${sale.invoice_no}</b><div class="small muted">${niceDate(sale.date)}</div></div></div>
        <div class="kv"><div><span>Customer</span><b>${sale.customer || 'Walk-in Customer'}</b></div><div><span>Payment Mode</span><b>${sale.payment_mode}</b></div>
          <div><span>Phone</span><b>${sale.phone || '-'}</b></div><div><span>Sold From</span><b>${sale.loc_type === 'van' ? 'Van #' + sale.loc_id : 'Warehouse'}</b></div></div>
        <table class="table"><thead>${tableHead(['Product', 'SKU', ['Qty', 'num'], ['Rate', 'num'], ['Amount', 'num']])}</thead>
          <tbody>${items.map((it) => html`<tr><td>${it.name}</td><td class="mono small">${it.sku}</td><td class="num mono">${amount(it.qty)}</td>
            <td class="num mono">${amount(it.rate)}</td><td class="num mono">${amount(it.amount)}</td></tr>`)}</tbody></table>
        <div style="margin-top:14px;margin-left:auto;max-width:320px">
          <div class="kv" style="grid-template-columns:1fr"><div><span>Subtotal</span><b>${money(sale.subtotal)}</b></div>
            <div><span>Discount</span><b>${money(sale.discount)}</b></div>
            <div><span>Net Total</span><b>${money(sale.total)}</b></div>
            <div><span>Paid</span><b>${money(sale.paid)}</b></div>
            <div><span>Credit</span><b>${money(sale.credit)}</b></div></div>
        </div>
        <div class="signrow"><div>Customer</div><div>Cashier</div></div>
      </div>`,
    }));
  });

  // ---------------- SPOT SALES ----------------
  app.get('/spot-sales', async (c) => {
    const user = c.get('user');
    const date = c.req.query('date') || todayPK();
    const rows = await q(c.env, `SELECT i.id AS issuance_id, i.van_id, i.total_value AS issued_value, i.total_qty,
        v.number, s.name AS salesman, r.name AS route,
        st.id AS settlement_id, st.sales_value, st.cash_sales, st.credit_sales, st.recovery, st.expenses, st.closing_balance, st.status
      FROM issuances i LEFT JOIN vans v ON v.id=i.van_id LEFT JOIN salesmen s ON s.id=i.salesman_id
      LEFT JOIN routes r ON r.id=i.route_id LEFT JOIN settlements st ON st.issuance_id=i.id
      WHERE i.date=? ORDER BY v.number`, date);

    const settlements = rows.filter((r) => r.settlement_id);
    const soldValue = r2(settlements.reduce((t, r) => t + num(r.sales_value), 0));
    const cash = r2(settlements.reduce((t, r) => t + num(r.cash_sales), 0));
    const credit = r2(settlements.reduce((t, r) => t + num(r.credit_sales), 0));

    const table = html`<table class="table"><thead>${tableHead(['Van', 'Salesman', 'Route', ['Issued Value', 'num'], ['Sold Stock Value', 'num'], ['Cash Sales', 'num'], ['Party Credit', 'num'], ['Recovery', 'num'], ['Closing', 'num'], 'Status', ''])}</thead>
      <tbody>${rows.length ? rows.map((r) => html`<tr>
        <td><b>${r.number}</b></td><td>${r.salesman || '-'}</td><td class="small muted">${r.route || '-'}</td>
        <td class="num mono">${money(r.issued_value)}</td>
        <td class="num mono">${r.settlement_id ? money(r.sales_value) : '-'}</td>
        <td class="num mono">${r.settlement_id ? money(r.cash_sales) : '-'}</td>
        <td class="num mono">${r.settlement_id ? money(r.credit_sales) : '-'}</td>
        <td class="num mono">${r.settlement_id ? money(r.recovery) : '-'}</td>
        <td class="num mono">${r.settlement_id ? money(r.closing_balance) : '-'}</td>
        <td>${r.settlement_id ? statusBadge(r.status) : badge('Not Settled', 'warn')}</td>
        <td>${r.settlement_id ? html`<a class="btn sm" href="/settlement/${r.settlement_id}">Slip</a>` : html`<a class="btn sm primary" href="/settlement/new?van=${r.van_id}&date=${date}">Settle</a>`}</td>
      </tr>`) : emptyRow(10, 'No vans issued stock on this date. Create the morning issuance first.')}</tbody></table>`;

    const detail = await q(c.env, `SELECT sti.issued_qty, sti.remaining_qty, sti.sold_qty, sti.sold_value, p.name
      FROM settlement_items sti JOIN products p ON p.id=sti.product_id JOIN settlements st ON st.id=sti.settlement_id
      WHERE st.date=? ORDER BY p.name`, date);

    return c.html(layout({
      user, active: '/spot-sales', title: 'Spot Sales Management',
      subtitle: 'Van-wise daily spot sales, unsold stock return and combined cash entry',
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions: html`<a class="btn primary" href="/settlement/new?date=${date}">+ Daily Settlement</a>
        <form method="get" action="/spot-sales" class="rowline"><input type="date" name="date" value="${date}" class="input" aria-label="Working date" /><button class="btn" type="submit">Load</button></form>`.toString(),
      children: html`
        ${flowBar('/spot-sales')}
        <div class="grid g4" style="margin-bottom:16px">
          ${stat('Sold Stock Value', money(soldValue), 'Morning issued minus returns', '')}
          ${stat('Cash Sales', money(cash), 'Combined daily cash', 'green')}
          ${stat('Credit Sales', money(credit), 'Party-wise credit', 'blue')}
          ${stat('Unsold / Returned', money(Math.max(0, rows.reduce((t, r) => t + num(r.issued_value), 0) - soldValue)), 'Back to warehouse value', 'red')}
        </div>
        ${card('Van-Wise Daily Spot Sales · ' + niceDate(date), table, { tight: true, hint: 'No separate invoice is needed for each cash sale. Morning stock minus evening return gives sold stock.' })}
        <div style="height:16px"></div>
        ${card('Product-Wise Sold Stock (All Vans)', html`<table class="table"><thead>${tableHead(['Product', ['Issued Qty', 'num'], ['Remaining Qty', 'num'], ['Sold Qty', 'num'], ['Sold Value', 'num']])}</thead>
          <tbody>${detail.length ? detail.map((d) => html`<tr><td>${d.name}</td><td class="num mono">${amount(d.issued_qty)}</td>
            <td class="num mono">${amount(d.remaining_qty)}</td><td class="num mono">${amount(d.sold_qty)}</td><td class="num mono">${money(d.sold_value)}</td></tr>`) : emptyRow(5)}</tbody></table>`, { tight: true })}`,
    }));
  });

  // ---------- API: issuance ----------
  app.get('/api/issuance', async (c) => {
    const user = c.get('user');
    const date = c.req.query('date') || todayPK();
    const vans = await q(c.env, 'SELECT * FROM vans WHERE active = 1 ORDER BY number');
    const selectedVan = num(c.req.query('van')) || vans[0]?.id || 0;
    const asg = selectedVan ? await assignmentFor(c.env, date, selectedVan) : null;
    const pendingClosingBalance = asg?.salesman_id ? await salesmanOutstanding(c.env, asg.salesman_id) : 0;
    const products = await q(c.env, `SELECT p.*, COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) AS wh
      FROM products p WHERE p.active = 1 ORDER BY p.name`);
    const list = await q(c.env, `SELECT i.*, v.number, s.name AS salesman, r.name AS route,
        (SELECT COUNT(*) FROM issuance_items ii WHERE ii.issuance_id = i.id) AS lines,
        (SELECT CASE WHEN EXISTS(SELECT 1 FROM settlements st WHERE st.issuance_id = i.id) THEN 1 ELSE 0 END) AS settled
      FROM issuances i LEFT JOIN vans v ON v.id=i.van_id LEFT JOIN salesmen s ON s.id=i.salesman_id LEFT JOIN routes r ON r.id=i.route_id
      WHERE i.date = ? ORDER BY v.number`, date);
    return c.json({ date, vans, selectedVan, asg, pendingClosingBalance, products, list });
  });

  // ---------- API: pos ----------
  app.get('/api/pos', async (c) => {
    const user = c.get('user');
    const customers = await q(c.env, `SELECT cu.id, cu.code, cu.name, cu.discount_pct, cu.credit_limit,
        COALESCE((SELECT SUM(debit-credit) FROM journal_lines WHERE account_code='1100' AND party_type='customer' AND party_id=cu.id),0) AS balance
      FROM customers cu WHERE cu.active=1 ORDER BY cu.name`);
    const products = await q(c.env, `SELECT p.*, COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) AS wh
      FROM products p WHERE p.active=1 ORDER BY p.name`);
    const vans = await q(c.env, 'SELECT * FROM vans WHERE active=1 ORDER BY number');
    const recent = await q(c.env, `SELECT s.*, cu.name AS customer FROM sales s LEFT JOIN customers cu ON cu.id=s.customer_id
      ORDER BY s.id DESC LIMIT 12`);
    return c.json({ customers, products, vans, recent });
  });

  // ---------- API: spot-sales ----------
  app.get('/api/spot-sales', async (c) => {
    const user = c.get('user');
    const rows = await q(c.env, `SELECT st.*, v.number, sm.name AS salesman FROM settlements st
      LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id
      WHERE st.status='posted' ORDER BY st.id DESC LIMIT 30`);
    return c.json({ settlements: rows });
  });
}
