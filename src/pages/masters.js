import { html, raw } from 'hono/html';
import { q, one, run, r2, postJournal, addStock, addBatchStock, batchStockQty, getOrCreateBatch, logAction, todayPK, shiftDate, partyBalance, stockValue } from '../db.js';
import { num, money, amount, niceDate, assignmentFor, backWith, customerAging } from '../lib.js';
import { layout, card, stat, field, selectField, badge, tableHead, emptyRow, moneyCell, statusBadge, iconSvg } from '../ui.js';

const WRITE = ['admin', 'manager'];

function guard(c, roles = WRITE) {
  const user = c.get('user');
  if (!roles.includes(user.role)) return c.text('You do not have permission for this action.', 403);
  return null;
}

export function masterRoutes(app) {
  // ---------------- PRODUCTS ----------------
  const productTone = (p) => {
    const s = `${p.category || ''} ${p.name || ''}`.toLowerCase();
    if (s.includes('lemon')) return 'amber';
    if (s.includes('mango') || s.includes('orange')) return 'orange';
    if (s.includes('water')) return 'blue';
    if (s.includes('diet') || s.includes('green')) return 'green';
    return '';
  };

  const filterProducts = (all, { search = '', cat = '', status = '' }) => all.filter((p) => {
    const hay = `${p.name} ${p.sku} ${p.category || ''}`.toLowerCase();
    if (search && !hay.includes(search.toLowerCase())) return false;
    if (cat && p.category !== cat) return false;
    if (status === 'active' && !p.active) return false;
    if (status === 'inactive' && p.active) return false;
    return true;
  });

  const loadProducts = (env) => q(env, `SELECT p.*,
      COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) AS wh,
      COALESCE((SELECT SUM(qty) FROM stock WHERE product_id=p.id AND loc_type='van'),0) AS van_qty
      FROM products p ORDER BY p.name`);

  app.get('/products', async (c) => {
    const user = c.get('user');
    const editId = num(c.req.query('edit'));
    const showForm = c.req.query('new') === '1' || !!editId;
    const editing = editId ? await one(c.env, 'SELECT * FROM products WHERE id = ?', editId) : null;
    const all = await loadProducts(c.env);
    const search = String(c.req.query('q') || '').trim();
    const cat = String(c.req.query('cat') || '').trim();
    const status = String(c.req.query('status') || '').trim();
    const products = filterProducts(all, { search, cat, status });
    const cats = [...new Set(all.map((p) => p.category).filter(Boolean))].sort();
    const activeCount = all.filter((p) => p.active).length;
    const cartons = all.reduce((t, p) => t + (p.unit === 'Carton' ? num(p.wh) : num(p.wh) / Math.max(1, num(p.pack_size, 1))), 0);

    const form = html`<form method="post" action="/products">
      ${editing ? html`<input type="hidden" name="id" value="${editing.id}" />` : ''}
      <div class="formgrid">
        ${field('SKU / Code', 'sku', { value: editing?.sku || '', required: true, placeholder: 'CN-1500' })}
        ${field('Product Name', 'name', { value: editing?.name || '', required: true, placeholder: 'Cola Next 1.5L' })}
        ${field('Category', 'category', { value: editing?.category || '', placeholder: 'Cola' })}
        ${selectField('Unit', 'unit', [['Bottle', 'Bottle'], ['Pet', 'Pet']], { selected: (editing?.unit === 'Carton' || editing?.unit === 'Pack') ? 'Pet' : (editing?.unit || 'Bottle') })}
        ${field('Bottles / Pet', 'pack_size', { type: 'number', value: editing?.pack_size ?? 6, min: 1, required: true })}
        ${field('Purchase Rate (cost)', 'purchase_rate', { type: 'number', step: '0.01', value: editing?.purchase_rate ?? '', required: true })}
        ${field('Bottle Rate', 'sale_rate', { type: 'number', step: '0.01', value: editing?.sale_rate ?? '', required: true })}
        ${field('Pet Rate', 'carton_rate', { type: 'number', step: '0.01', value: editing?.carton_rate ?? 0 })}
      </div>
      <div class="formfoot">
        <a class="btn" href="/products">Cancel</a>
        <button class="btn primary" type="submit">${editing ? 'Update Product' : 'Save Product'}</button>
      </div>
    </form>`;

    const rows = products.map((p) => html`<tr>
      <td><div class="prodcell"><span class="picon ${productTone(p)}">${raw(iconSvg('bottle'))}</span><div><b>${p.name}</b><div class="small muted">${p.sku}</div></div></div></td>
      <td>${amount(p.pack_size)} bottles / pet</td>
      <td class="num mono">${amount(p.purchase_rate)}</td>
      <td class="num mono">${amount(p.sale_rate)}</td>
      <td class="num mono">${amount(p.carton_rate)}</td>
      <td class="num mono">${amount(p.wh)}</td>
      <td class="num mono">${amount(p.van_qty)}</td>
      <td>${p.active ? badge('Active', 'ok round') : badge('Inactive', 'mute round')}</td>
      <td class="no-print" style="white-space:nowrap">
        <a class="iconbtn sm" href="/products?edit=${p.id}" title="Edit ${p.name}" aria-label="Edit ${p.name}" style="display:inline-grid;vertical-align:middle">${raw(iconSvg('pencil'))}</a>
        <form method="post" action="/products/${p.id}/toggle" style="display:inline-block;margin-left:4px;vertical-align:middle">
          <button class="iconbtn sm" type="submit" title="${p.active ? 'Disable' : 'Enable'} ${p.name}" aria-label="${p.active ? 'Disable' : 'Enable'} ${p.name}">${raw(iconSvg('power'))}</button></form>
      </td>
    </tr>`);

    const qs = new URLSearchParams();
    if (search) qs.set('q', search);
    if (cat) qs.set('cat', cat);
    if (status) qs.set('status', status);

    const catalog = html`<section class="panel">
      <div class="panel-heading dir-head">
        <div class="ph-main"><div class="panel-icon">${raw(iconSvg('products'))}</div><div><h2>Product Catalog</h2><p>All products with rates and stock</p></div></div>
        <form method="get" action="/products" class="catbar no-print" role="search">
          <label class="catsearch">${raw(iconSvg('search'))}<input class="input" name="q" value="${search}" placeholder="Search products or SKU" aria-label="Search products or SKU" /></label>
          <select class="input" name="cat" onchange="this.form.submit()" aria-label="Category">
            <option value="">All Categories</option>
            ${cats.map((x) => html`<option value="${x}" ${x === cat ? raw('selected') : ''}>${x}</option>`)}
          </select>
          <select class="input" name="status" onchange="this.form.submit()" aria-label="Status">
            <option value="">All Status</option>
            <option value="active" ${status === 'active' ? raw('selected') : ''}>Active</option>
            <option value="inactive" ${status === 'inactive' ? raw('selected') : ''}>Inactive</option>
          </select>
          <button class="btn sm" type="submit">${raw(iconSvg('search'))} Search</button>
          ${(search || cat || status) ? html`<a class="btn sm" href="/products">Clear</a>` : ''}
        </form>
      </div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['Product / SKU', 'Pack Size', ['Purchase Rate', 'num'], ['Selling Rate', 'num'], ['Pet Rate', 'num'], ['Warehouse', 'num'], ['Van Stock', 'num'], 'Status', 'Actions'])}</thead>
        <tbody>${rows.length ? rows : html`<tr><td colspan="9"><div class="empty-state">${raw(iconSvg('products'))}<b>No records found.</b><span>No products match your filter.</span></div></td></tr>`}</tbody></table></div>
      <div class="catfoot">${products.length ? `Showing 1–${products.length} of ${products.length}${(search || cat || status) ? ` (filtered from ${all.length})` : ''} products` : `Showing 0 of ${all.length}`}</div>
    </section>`;

    return c.html(layout({
      user, active: '/products', title: 'Products & Rates',
      subtitle: 'Manage products, packaging, prices and stock.',
      actions: html`<a class="btn outline-red" href="/products/export${qs.toString() ? '?' + qs.toString() : ''}">${raw(iconSvg('download'))}Export</a>
        <a class="btn primary" href="/products?new=1${qs.toString() ? '&' + qs.toString() : ''}">${raw(iconSvg('plus'))}Add product</a>`.toString(),
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`
        ${showForm ? html`<div style="margin-bottom:16px">${card(editing ? 'Edit Product' : 'Add New Product', form, { hint: 'Rates are per selling unit' })}</div>` : ''}
        <div class="grid g3" style="margin-bottom:16px">
          ${stat('Active SKUs', String(activeCount), all.length !== activeCount ? `${all.length} total in catalog` : 'All products available', 'red')}
          ${stat('Warehouse stock value', money(await stockValue(c.env, 'warehouse', 1)), 'At purchase cost', 'blue')}
          ${stat('Pet in stock', amount(cartons), 'Approx. pack conversion', 'green')}
        </div>
        ${catalog}`,
    }));
  });

  app.get('/products/export', async (c) => {
    const all = await loadProducts(c.env);
    const rows = filterProducts(all, {
      search: String(c.req.query('q') || '').trim(),
      cat: String(c.req.query('cat') || '').trim(),
      status: String(c.req.query('status') || '').trim(),
    });
    const cell = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
    const lines = [['SKU', 'Product', 'Category', 'Pack Size', 'Purchase Rate', 'Selling Rate', 'Pet Rate', 'Warehouse', 'Van Stock', 'Status'].map(cell).join(',')];
    for (const p of rows) {
      lines.push([p.sku, p.name, p.category || '', p.pack_size, p.purchase_rate, p.sale_rate, p.carton_rate, p.wh, p.van_qty, p.active ? 'Active' : 'Inactive'].map(cell).join(','));
    }
    return c.body('\ufeff' + lines.join('\r\n'), 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="products-${todayPK()}.csv"`,
    });
  });

  app.get('/products/:id', async (c) => {
    const id = num(c.req.param('id'));
    if (!id) return c.redirect('/products');
    return c.redirect(`/products?edit=${id}`);
  });

  app.post('/products', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const id = num(b.id);
    if (!b.sku || !b.name || num(b.sale_rate) <= 0) return backWith(c, '/products', 'err', 'SKU, name and selling rate are required.');
    if (id) {
      await run(c.env, `UPDATE products SET sku=?, name=?, category=?, unit=?, pack_size=?, purchase_rate=?, sale_rate=?, carton_rate=? WHERE id=?`,
        String(b.sku).trim(), String(b.name).trim(), b.category || '', b.unit || 'Bottle', num(b.pack_size, 1), num(b.purchase_rate), num(b.sale_rate), num(b.carton_rate), id);
      await logAction(c.env, c.get('user').id, c.get('user').username, 'product.update', `Product ${b.sku}`);
      return backWith(c, '/products', 'ok', 'Product updated.');
    }
    try {
      const cid = c.get('companyId') || 1;
      await run(c.env, `INSERT INTO products (company_id, sku, name, category, unit, pack_size, purchase_rate, sale_rate, carton_rate, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,1,?)`,
        cid, String(b.sku).trim(), String(b.name).trim(), b.category || '', b.unit || 'Bottle', num(b.pack_size, 1), num(b.purchase_rate), num(b.sale_rate), num(b.carton_rate), new Date().toISOString());
    } catch {
      return backWith(c, '/products', 'err', 'This SKU already exists.');
    }
    await logAction(c.env, c.get('user').id, c.get('user').username, 'product.create', `${b.name}`);
    return backWith(c, '/products', 'ok', 'Product saved.');
  });

  app.post('/products/:id/toggle', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    await run(c.env, 'UPDATE products SET active = 1 - active WHERE id = ?', num(c.req.param('id')));
    return backWith(c, '/products', 'ok', 'Product status changed.');
  });

  // ---------- API: inventory ----------
  app.get('/api/inventory', async (c) => {
    const user = c.get('user');
    const stockRows = await q(c.env, `SELECT p.sku, p.name, p.unit, p.purchase_rate,
        COALESCE(SUM(CASE WHEN s.loc_type='warehouse' THEN s.qty END),0) AS wh_qty,
        COALESCE(SUM(CASE WHEN s.loc_type='van' THEN s.qty END),0) AS van_qty
      FROM products p LEFT JOIN stock s ON s.product_id = p.id
      GROUP BY p.id ORDER BY p.name`);
    const moves = await q(c.env, `SELECT m.*, p.name, p.sku FROM stock_moves m JOIN products p ON p.id = m.product_id
      ORDER BY m.date DESC, m.id DESC LIMIT 40`);
    const purchases = await q(c.env, `SELECT pu.*, s.name AS supplier,
      (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = pu.id) AS lines
      FROM purchases pu LEFT JOIN suppliers s ON s.id = pu.supplier_id ORDER BY pu.date DESC, pu.id DESC LIMIT 10`);
    const adj = await q(c.env, `SELECT a.*, p.name FROM stock_adjustments a JOIN products p ON p.id = a.product_id
      ORDER BY a.date DESC, a.id DESC LIMIT 15`);
    return c.json({ stockRows, moves, purchases, adj });
  });

  // ---------- API: vans ----------
  app.get('/api/vans', async (c) => {
    const user = c.get('user');
    const today = todayPK();
    const vans = await q(c.env, 'SELECT * FROM vans ORDER BY number');
    const vansView = [];
    for (const v of vans) {
      const asg = await assignmentFor(c.env, today, v.id);
      vansView.push({
        ...v,
        salesman: asg?.salesman_name || '-',
        route: asg?.route_name || '-',
        outstanding: asg ? await partyBalance(c.env, '1300', 'salesman', asg.salesman_id) : 0,
        stock: await stockValue(c.env, 'van', v.id),
      });
    }
    const salesmen = await q(c.env, 'SELECT * FROM salesmen ORDER BY name');
    return c.json({ vans: vansView, salesmen });
  });

  // ---------- API: customers ----------
  app.get('/api/customers', async (c) => {
    const user = c.get('user');
    const rows = await q(c.env, `SELECT cu.*, COALESCE((SELECT SUM(debit-credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) AS balance FROM customers cu ORDER BY cu.name`);
    return c.json({ customers: rows });
  });

  // ---------- API: products ----------
  app.get('/api/products', async (c) => {
    const user = c.get('user');
    const all = await loadProducts(c.env);
    const search = String(c.req.query('q') || '').trim().toLowerCase();
    const cat = String(c.req.query('cat') || '').trim();
    const status = String(c.req.query('status') || '').trim();
    let products = all;
    if (search) products = products.filter((p) => String(p.name).toLowerCase().includes(search) || String(p.sku).toLowerCase().includes(search));
    if (cat) products = products.filter((p) => p.category === cat);
    if (status === 'active') products = products.filter((p) => p.active);
    if (status === 'inactive') products = products.filter((p) => !p.active);
    const cats = [...new Set(all.map((p) => p.category).filter(Boolean))].sort();
    return c.json({ products, cats, total: all.length });
  });

  app.post('/api/products', async (c) => {
    const denied = guard(c); if (denied) return denied;
    const b = await c.req.json().catch(() => ({}));
    if (!b.sku || !b.name || num(b.sale_rate) <= 0) return c.json({ error: 'SKU, name and selling rate are required.' }, 400);
    const id = num(b.id);
    if (id) {
      await run(c.env, `UPDATE products SET sku=?, name=?, category=?, unit=?, pack_size=?, purchase_rate=?, sale_rate=?, carton_rate=? WHERE id=?`,
        String(b.sku).trim(), String(b.name).trim(), b.category || '', b.unit || 'Bottle', num(b.pack_size, 1), num(b.purchase_rate), num(b.sale_rate), num(b.carton_rate), id);
      return c.json({ ok: true, id });
    }
    try {
      const cid = c.get('companyId') || 1;
      await run(c.env, `INSERT INTO products (company_id, sku, name, category, unit, pack_size, purchase_rate, sale_rate, carton_rate, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,1,?)`,
        cid, String(b.sku).trim(), String(b.name).trim(), b.category || '', b.unit || 'Bottle', num(b.pack_size, 1), num(b.purchase_rate), num(b.sale_rate), num(b.carton_rate), new Date().toISOString());
    } catch {
      return c.json({ error: 'This SKU already exists.' }, 400);
    }
    return c.json({ ok: true });
  });

  app.post('/api/products/:id/toggle', async (c) => {
    const denied = guard(c); if (denied) return denied;
    await run(c.env, 'UPDATE products SET active = 1 - active WHERE id = ?', num(c.req.param('id')));
    return c.json({ ok: true });
  });

  // ---------------- INVENTORY ----------------
  app.get('/inventory', async (c) => {
    const user = c.get('user');
    const tab = c.req.query('tab') || 'stock';
    const today = todayPK();
    const invQ = String(c.req.query('q') || '').trim();
    const invStatus = String(c.req.query('ss') || '').trim();

    const products = await q(c.env, 'SELECT * FROM products WHERE active = 1 ORDER BY name');
    const productOptions = products.map((p) => [p.id, `${p.sku} · ${p.name}`]);
    const vanOptions = (await q(c.env, 'SELECT id, number FROM vans WHERE active = 1 ORDER BY number')).map((v) => [v.id, v.number]);
    const whOptions = (await q(c.env, 'SELECT id, name FROM warehouses ORDER BY id')).map((w) => [w.id, w.name]);

    const stockRows = await q(c.env, `SELECT p.sku, p.name, p.unit, p.purchase_rate,
        COALESCE(SUM(CASE WHEN s.loc_type='warehouse' THEN s.qty END),0) AS wh_qty,
        COALESCE(SUM(CASE WHEN s.loc_type='van' THEN s.qty END),0) AS van_qty
      FROM products p LEFT JOIN stock s ON s.product_id = p.id
      GROUP BY p.id ORDER BY p.name`);

    const moves = await q(c.env, `SELECT m.*, p.name, p.sku FROM stock_moves m JOIN products p ON p.id = m.product_id
      ORDER BY m.date DESC, m.id DESC LIMIT 40`);

    const purchases = await q(c.env, `SELECT pu.*, s.name AS supplier,
      (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = pu.id) AS lines
      FROM purchases pu LEFT JOIN suppliers s ON s.id = pu.supplier_id ORDER BY pu.date DESC, pu.id DESC LIMIT 10`);

    const adj = await q(c.env, `SELECT a.*, p.name FROM stock_adjustments a JOIN products p ON p.id = a.product_id
      ORDER BY a.date DESC, a.id DESC LIMIT 15`);

    const batchStockRows = await q(c.env, `SELECT b.id AS batch_id, p.sku, p.name, b.batch_number, b.expiry_date,
        COALESCE(SUM(CASE WHEN sb.loc_type='warehouse' THEN sb.qty END),0) AS wh_qty,
        COALESCE(SUM(CASE WHEN sb.loc_type='van' THEN sb.qty END),0) AS van_qty
      FROM batches b JOIN products p ON p.id = b.product_id
      LEFT JOIN stock_batches sb ON sb.batch_id = b.id
      GROUP BY b.id ORDER BY p.name, b.expiry_date, b.batch_number`);

    const returnBatches = await q(c.env, `SELECT b.id AS batch_id, p.id AS product_id, p.name AS product_name, p.sku, b.batch_number, b.expiry_date,
        COALESCE(SUM(CASE WHEN sb.loc_type='warehouse' THEN sb.qty END),0) AS wh_qty
      FROM batches b JOIN products p ON p.id = b.product_id
      LEFT JOIN stock_batches sb ON sb.batch_id = b.id
      GROUP BY b.id HAVING wh_qty > 0 ORDER BY p.name, b.batch_number`);

    const suppliers = await q(c.env, 'SELECT * FROM suppliers ORDER BY name');
    const warehouses = await q(c.env, 'SELECT * FROM warehouses ORDER BY id');

    const tabLink = (key, label, ic) => html`<a href="/inventory?tab=${key}" class="${tab === key ? 'on' : ''}">${raw(iconSvg(ic))}<span>${label}</span></a>`;

    const purchaseReturnTab = html`<section class="panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('recovery'))}</div><div><h2>Purchase Return to Manufacturer</h2><p>Return faulty stock to supplier/manufacturer</p></div></div>
      <form method="post" action="/inventory/purchase-return">
        <div class="pf-row r1" style="grid-template-columns:repeat(4,minmax(0,1fr))">
          <div class="pf-field"><label>Date</label><input class="control" type="date" name="date" value="${today}" /></div>
          <div class="pf-field"><label>Supplier</label><select class="control" name="supplier_id">${suppliers.map((s) => html`<option value="${s.id}">${s.name}</option>`)}</select></div>
          <div class="pf-field"><label>Batch (warehouse stock)</label><select class="control" name="batch_id">${returnBatches.map((b) => html`<option value="${b.batch_id}">${b.product_name} · ${b.batch_number || 'no batch'} · qty ${amount(b.wh_qty)}</option>`)}</select></div>
          <div class="pf-field"><label>Qty</label><input class="control" type="number" min="0" step="1" name="qty" value="0" /></div>
        </div>
        <div class="pf-row r1" style="grid-template-columns:1fr">
          <div class="pf-field"><label>Reason</label><input class="control" type="text" name="reason" placeholder="Defective bottles..." /></div>
        </div>
        <div class="form-footer"><button class="primary recv-btn" type="submit">${raw(iconSvg('plus'))} Create Purchase Return</button></div>
      </form>
    </section>`;

    const batchStockTable = html`<section class="panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('reports'))}</div><div><h2>Batch-wise Stock</h2><p>Stock quantities by batch and location</p></div></div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['SKU', 'Product', 'Batch', 'Expiry', ['Warehouse Qty', 'num'], ['Van Qty', 'num']])}</thead>
        <tbody>${batchStockRows.length ? batchStockRows.map((b) => html`<tr>
          <td class="mono">${b.sku}</td><td>${b.name}</td>
          <td class="mono">${b.batch_number || '-'}</td><td>${b.expiry_date || '-'}</td>
          <td class="num mono">${amount(b.wh_qty)}</td><td class="num mono">${amount(b.van_qty)}</td>
        </tr>`) : emptyRow(6, 'No batch stock yet. Receive stock with batch numbers to track batches.')}
      </tbody></table></div>
    </section>`;

    const stockStatus = (wh) => {
      const w = num(wh);
      if (w <= 0) return ['Out of stock', 'bad'];
      if (w < 100) return ['Low stock', 'warn'];
      return ['In stock', 'ok'];
    };
    const filteredStock = stockRows.filter((s) => {
      const hay = `${s.sku} ${s.name}`.toLowerCase();
      if (invQ && !hay.includes(invQ.toLowerCase())) return false;
      const [label] = stockStatus(s.wh_qty);
      if (invStatus === 'in' && label !== 'In stock') return false;
      if (invStatus === 'low' && label !== 'Low stock') return false;
      if (invStatus === 'out' && label !== 'Out of stock') return false;
      return true;
    });
    const stockTable = html`<section class="panel">
      <div class="panel-heading dir-head">
        <div class="ph-main"><div class="panel-icon">${raw(iconSvg('reports'))}</div><div><h2>Stock Position</h2><p>Current stock details across all products</p></div></div>
        <form method="get" action="/inventory" class="catbar no-print" role="search">
          <input type="hidden" name="tab" value="stock" />
          <label class="catsearch">${raw(iconSvg('search'))}<input class="input" name="q" value="${invQ}" placeholder="Search product, SKU..." aria-label="Search product, SKU" /></label>
          <select class="input" name="ss" onchange="this.form.submit()" aria-label="Stock status">
            <option value="" ${invStatus === '' ? raw('selected') : ''}>Stock status: All</option>
            <option value="in" ${invStatus === 'in' ? raw('selected') : ''}>In stock</option>
            <option value="low" ${invStatus === 'low' ? raw('selected') : ''}>Low stock</option>
            <option value="out" ${invStatus === 'out' ? raw('selected') : ''}>Out of stock</option>
          </select>
          <button class="btn sm" type="submit">${raw(iconSvg('search'))} Search</button>
          ${(invQ || invStatus) ? html`<a class="btn sm" href="/inventory?tab=stock">Clear</a>` : ''}
        </form>
      </div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['SKU', 'Product', ['Warehouse Qty', 'num'], ['Van Qty', 'num'], ['Cost Rate', 'num'], ['Stock Value', 'num'], 'Stock Status'])}</thead>
        <tbody>${filteredStock.length ? filteredStock.map((s) => {
          const [label, tone] = stockStatus(s.wh_qty);
          return html`<tr>
            <td class="mono">${s.sku}</td><td>${s.name}</td>
            <td class="num mono">${amount(s.wh_qty)}</td><td class="num mono">${amount(s.van_qty)}</td>
            <td class="num mono">${amount(s.purchase_rate)}</td>
            <td class="num mono">${amount((num(s.wh_qty) + num(s.van_qty)) * num(s.purchase_rate))}</td>
            <td>${badge(label, tone + ' round')}</td></tr>`;
        }) : html`<tr><td colspan="7"><div class="empty-state">${raw(iconSvg('box'))}<b>No records found.</b><span>No stock rows match your search.</span></div></td></tr>`}</tbody></table></div>
      <div class="catfoot">${filteredStock.length ? `Showing 1–${filteredStock.length} of ${filteredStock.length}${(invQ || invStatus) ? ` (filtered from ${stockRows.length})` : ''} entries` : `No stock rows match. ${stockRows.length} total.`}</div>
    </section>`;

    const pfField = (label, inner, req = false) => html`<div class="pf-field"><label>${label}${req ? raw('<i>*</i>') : ''}</label>${inner}</div>`;
    const pfProduct = (i) => html`<select class="control" name="items[${i}][product_id]"><option value="">Select product</option>${productOptions.map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select>`;
    const pfMoney = (i, val) => html`<div class="unit-wrap"><input class="control" type="number" step="0.01" min="0" name="items[${i}][rate]" value="${val}" /><span class="unit">PKR</span></div>`;
    const purchaseForm = html`<form method="post" action="/inventory/purchase" class="purchase-form">
      <div class="pf-row r1">
        ${pfField('Date', html`<input class="control" type="date" name="date" value="${today}" required />`, true)}
        ${pfField('Supplier', html`<select class="control" name="supplier_id" required><option value="">Select supplier</option>${suppliers.map((s) => html`<option value="${s.id}">${s.name}</option>`)}</select>`, true)}
        ${pfField('Invoice No', html`<input class="control" type="text" name="invoice_no" placeholder="SUP-1234" autocomplete="off" />`)}
        ${pfField('Paid Amount', html`<div class="unit-wrap"><input class="control" type="number" step="0.01" min="0" name="paid" value="0" /><span class="unit">PKR</span></div>`)}
      </div>
      <div class="pf-row r2">
        ${pfField('Warehouse', html`<select class="control" name="warehouse_id" required>${whOptions.map(([v, l]) => html`<option value="${v}" ${String(v) === '1' ? raw('selected') : ''}>${l}</option>`)}</select>`)}
        ${pfField('Product', pfProduct(0), true)}
        ${pfField('Qty', html`<input class="control" type="number" step="0.01" min="0" name="items[0][qty]" value="0" />`, true)}
        ${pfField('Free / Bonus', html`<input class="control" type="number" step="1" min="0" name="items[0][free_qty]" value="0" />`)}
        ${pfField('Rate', pfMoney(0, '0.00'))}
        ${pfField('Batch No.', html`<input class="control" type="text" name="items[0][batch_number]" placeholder="B-001" />`)}
        ${pfField('Expiry', html`<input class="control" type="date" name="items[0][expiry_date]" />`)}
      </div>
      <div id="pfExtra"></div>
      <div class="form-footer">
        <button type="button" class="soft-btn" onclick="addPurchaseLine()">${raw(iconSvg('plus'))} Add Line</button>
        <button type="submit" class="primary recv-btn">${raw(iconSvg('receipt'))} Receive Stock ${raw(iconSvg('arrowRight'))}</button>
      </div>
      <template id="pfLineTpl"><div class="pf-row extra">
        <div></div>
        <div class="pf-field">${pfProduct('__i__')}</div>
        <div class="pf-field"><input class="control" type="number" step="0.01" min="0" name="items[__i__][qty]" value="0" /></div>
        <div class="pf-field"><input class="control" type="number" step="1" min="0" name="items[__i__][free_qty]" value="0" /></div>
        <div class="pf-field">${pfMoney('__i__', '0.00')}</div>
        <div class="pf-field"><input class="control" type="text" name="items[__i__][batch_number]" placeholder="B-001" /></div>
        <div class="pf-field"><input class="control" type="date" name="items[__i__][expiry_date]" /></div>
        <button type="button" class="line-remove" title="Remove line" aria-label="Remove line" onclick="this.closest('.pf-row').remove()">×</button>
      </div></template>
    </form>`;

    const adjustForm = html`<form method="post" action="/inventory/adjust">
      <div class="pf-row r1">
        ${pfField('Date', html`<input class="control" type="date" name="date" value="${today}" required />`, true)}
        ${pfField('Product', html`<select class="control" name="product_id" required><option value="">Select product</option>${productOptions.map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select>`, true)}
        ${pfField('Type', html`<select class="control" name="type" required><option value="return">Stock Return (increase)</option><option value="damage">Damaged Stock (decrease)</option><option value="leakage">Leakage (decrease, company comp 0.5%)</option><option value="wastage">Wastage (decrease)</option><option value="batch_fault">Batch Fault (pending, no stock change)</option><option value="adjustment">Adjustment (+/-)</option></select>`, true)}
        ${pfField('Quantity', html`<input class="control" type="number" step="0.01" name="qty" placeholder="0" required />`, true)}
      </div>
      <div class="pf-row r2">
        ${pfField('Location', html`<select class="control" name="loc_type" required><option value="warehouse">Warehouse</option><option value="van">Van</option></select>`, true)}
        ${pfField('Warehouse', html`<select class="control" name="warehouse_id">${whOptions.map(([v, l]) => html`<option value="${v}" ${String(v) === '1' ? raw('selected') : ''}>${l}</option>`)}</select>`)}
        ${pfField('Van', html`<select class="control" name="van_id"><option value="">-</option>${vanOptions.map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select>`)}
        ${pfField('Notes', html`<input class="control" type="text" name="notes" placeholder="Leakage, breakage, return..." autocomplete="off" />`)}
      </div>
      <div class="form-footer">
        <span class="small muted">Use negative quantity for adjustment decrease.</span>
        <button type="submit" class="primary recv-btn">${raw(iconSvg('recovery'))} Post Adjustment</button>
      </div>
    </form>`;

    const movesTable = html`<section class="panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('issuance'))}</div><div><h2>Stock Movement Ledger</h2><p>All stock in and out records</p></div></div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['Date', 'Product', 'Type', ['Qty', 'num'], ['Rate', 'num'], 'Location', 'Reference'])}</thead>
        <tbody>${moves.length ? moves.map((m) => html`<tr>
          <td>${niceDate(m.date)}</td><td>${m.name}<div class="small muted">${m.sku}</div></td>
          <td>${badge(m.type, (m.qty > 0 ? 'ok' : 'warn') + ' round')}</td>
          <td class="num mono">${amount(m.qty)}</td><td class="num mono">${amount(m.rate)}</td>
          <td>${m.loc_type === 'van' ? 'Van #' + m.loc_id : 'Warehouse'}</td>
          <td class="small muted">${m.ref_type || ''}${m.ref_id ? ' #' + m.ref_id : ''}</td></tr>`) : html`<tr><td colspan="7"><div class="empty-state">${raw(iconSvg('issuance'))}<b>No records found.</b><span>Stock movements will appear here after purchases, issuance or sales.</span></div></td></tr>`}</tbody></table></div>
      <div class="catfoot">${moves.length ? `Showing 1–${moves.length} of ${moves.length} movements` : 'No stock movements yet.'}</div>
    </section>`;

    const purchaseTable = html`<div class="table-wrap"><table class="table"><thead>${tableHead(['Date', 'Supplier', 'Invoice', ['Lines', 'num'], ['Total', 'num'], ['Paid', 'num']])}</thead>
      <tbody>${purchases.length ? purchases.map((p) => html`<tr><td>${niceDate(p.date)}</td><td>${p.supplier || '-'}</td><td class="mono">${p.invoice_no || '-'}</td>
        <td class="num">${p.lines}</td><td class="num mono">${money(p.total)}</td><td class="num mono">${money(p.paid)}</td></tr>`) : html`<tr><td colspan="6"><div class="empty-state">${raw(iconSvg('receipt'))}<b>No records found.</b><span>Add a new purchase to see recent data here.</span></div></td></tr>`}</tbody></table></div>`;

    const adjTable = html`<div class="table-wrap"><table class="table"><thead>${tableHead(['Date', 'Product', 'Type', ['Qty', 'num'], ['Value', 'num'], 'Notes'])}</thead>
      <tbody>${adj.length ? adj.map((a) => html`<tr><td>${niceDate(a.date)}</td><td>${a.name}</td><td>${badge(a.type, (a.type === 'damage' || a.type === 'leakage' || a.type === 'wastage') ? 'bad' : ((a.type === 'batch_fault' || a.type === 'baj_fault') ? 'warn' : 'info'))}</td>
        <td class="num mono">${amount(a.qty)}</td><td class="num mono">${money(a.value)}</td><td class="small muted">${a.notes || '-'}</td></tr>`) : html`<tr><td colspan="6"><div class="empty-state">${raw(iconSvg('receipt'))}<b>No records found.</b><span>Post a return or damage entry to see recent data here.</span></div></td></tr>`}</tbody></table></div>`;

    const whList = [];
    for (const w of warehouses) whList.push({ ...w, value: await stockValue(c.env, 'warehouse', w.id) });
    const warehouseBox = html`<section class="panel"><div class="panel-heading"><div class="panel-icon">${raw(iconSvg('box'))}</div><div><h2>Warehouse Management</h2><p>Stock value and new warehouse setup</p></div></div>
      <div class="grid g2">
        <div>${whList.map((w) => html`<div class="rowline" style="justify-content:space-between;border-bottom:1px solid var(--line);padding:7px 0">
          <span><b>${w.name}</b><div class="small muted">${w.address || ''}</div></span>
          <span class="pill">${money(w.value)}</span></div>`)}</div>
        <form method="post" action="/inventory/warehouse">
          <div class="pf-row r1" style="grid-template-columns:1fr 1fr">
            ${pfField('New Warehouse', html`<input class="control" type="text" name="name" placeholder="Depot 2" required />`, true)}
            ${pfField('Address', html`<input class="control" type="text" name="address" placeholder="Industrial Estate, Lahore" />`)}
          </div>
          <div class="form-footer" style="margin-top:2px"><span class="small muted">New depots appear in the warehouse list.</span><button class="primary" type="submit">${raw(iconSvg('plus'))} Add Warehouse</button></div>
        </form>
      </div>
    </section>`;

    const purchaseTab = html`<section class="panel"><div class="panel-heading"><div class="panel-icon">${raw(iconSvg('box'))}</div><div><h2>Purchase &amp; Stock Receiving</h2><p>Add new purchase details and update stock</p></div></div>${purchaseForm}</section>
      <section class="panel recent purchase-panel"><div class="panel-heading"><div class="panel-icon">${raw(iconSvg('recovery'))}</div><div><h2>Recent Purchases</h2><p>Latest purchase records</p></div></div>${purchaseTable}</section>`;

    const adjustTab = html`<div class="grid g2" style="margin-bottom:19px">
        <section class="panel"><div class="panel-heading"><div class="panel-icon">${raw(iconSvg('recovery'))}</div><div><h2>Stock Return / Damage / Adjustment</h2><p>Post returns, damages and stock corrections</p></div></div>${adjustForm}</section>
        ${warehouseBox}
      </div>
      <section class="panel purchase-panel"><div class="panel-heading"><div class="panel-icon">${raw(iconSvg('receipt'))}</div><div><h2>Recent Adjustments</h2><p>Latest stock return and damage entries</p></div></div>${adjTable}</section>`;

    const body = tab === 'moves' ? movesTable
      : tab === 'purchase' ? purchaseTab
      : tab === 'adjust' ? adjustTab
      : tab === 'batchstock' ? batchStockTable
      : tab === 'purchasereturn' ? purchaseReturnTab
      : html`${stockTable}<div style="height:14px"></div><div class="small muted">Closing stock = opening + purchases + returns − issuance − sales − damages.</div>`;

    return c.html(layout({
      user, active: '/inventory', title: 'Inventory & Stock',
      subtitle: 'Opening & closing stock, receiving, returns, damages and warehouses',
      hero: true, heroIcon: 'inventory',
      actions: html`<a class="btn primary" href="/inventory?tab=purchase">${raw(iconSvg('plus'))} Receive Stock</a>`.toString(),
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`<div class="tabs">${tabLink('stock', 'Stock Position', 'reports')}${tabLink('batchstock', 'Batch Stock', 'reports')}${tabLink('purchase', 'Purchase / Receive', 'box')}${tabLink('purchasereturn', 'Purchase Return', 'recovery')}${tabLink('adjust', 'Returns & Damages', 'recovery')}${tabLink('moves', 'Stock Movements', 'issuance')}</div>
        ${tab === 'stock' ? html`        <div class="grid g4" style="margin-bottom:16px">
          ${stat('Warehouse Value', money(await stockValue(c.env, 'warehouse', 1)), '', '')}
          ${stat('Van Stock Value', money(await stockValue(c.env, 'van', 1) + await stockValue(c.env, 'van', 2) + await stockValue(c.env, 'van', 3) + await stockValue(c.env, 'van', 4)), '', '')}
          ${stat('Damaged This Month', money((await one(c.env, `SELECT COALESCE(SUM(value),0) v FROM stock_adjustments WHERE type='damage' AND date >= ?`, today.slice(0, 7) + '-01'))?.v || 0), '', 'red')}
          ${stat('Leakage This Month', money((await one(c.env, `SELECT COALESCE(SUM(value),0) v FROM stock_adjustments WHERE type='leakage' AND date >= ?`, today.slice(0, 7) + '-01'))?.v || 0), '', 'red')}
          ${stat('Baj Fault Pending', amount((await one(c.env, `SELECT COALESCE(SUM(qty),0) v FROM stock_adjustments WHERE type IN ('batch_fault','baj_fault')`))?.v || 0), 'bottles pending company replace', 'amber')}
          ${stat('Low Stock Alerts', String(stockRows.filter((s) => num(s.wh_qty) < 100).length), '', 'red')}
        </div>` : ''}
        ${html`${body}`}`,
    }));
  });

  app.post('/inventory/purchase', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody({ all: true });
    const date = String(b.date || todayPK());
    const whId = num(b.warehouse_id, 1);
    const rows = [];
    for (const key of Object.keys(b)) {
      const m = key.match(/^items\[(\d+)\]\[product_id\]$/);
      if (!m) continue;
      const i = m[1];
      const pid = num(b[`items[${i}][product_id]`]);
      const qn = num(b[`items[${i}][qty]`]);
      const freeQty = Math.max(0, num(b[`items[${i}][free_qty]`]));
      const rate = num(b[`items[${i}][rate]`]);
      const batch = String(b[`items[${i}][batch_number]`] || '').trim();
      const expiry = String(b[`items[${i}][expiry_date]`] || '').trim();
      if (pid && (qn > 0 || freeQty > 0)) rows.push({ pid, qty: qn, freeQty, rate, amt: r2(qn * rate), batch, expiry });
    }
    if (!rows.length) return backWith(c, '/inventory?tab=purchase', 'err', 'Add at least one product with quantity.');
    const total = r2(rows.reduce((t, r) => t + r.amt, 0));
    const paid = Math.min(r2(num(b.paid)), total);
    const cid = c.get('companyId') || 1;
    const purchaseId = (await run(c.env,
      'INSERT INTO purchases (company_id, date, supplier_id, invoice_no, total, paid, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      cid, date, num(b.supplier_id) || null, b.invoice_no || '', total, paid, '', c.get('user').id, new Date().toISOString())).meta.last_row_id;
    for (const r of rows) {
      const batchId = await getOrCreateBatch(c.env, r.pid, r.batch, r.expiry, num(b.supplier_id) || null, purchaseId);
      const totalStockIn = r2(r.qty + r.freeQty);
      await run(c.env, 'INSERT INTO purchase_items (purchase_id, product_id, qty, free_qty, rate, amount, batch_number, expiry_date, batch_id) VALUES (?,?,?,?,?,?,?,?,?)', purchaseId, r.pid, r.qty, r.freeQty, r.rate, r.amt, r.batch || null, r.expiry || null, batchId);
      await addStock(c.env, r.pid, 'warehouse', whId, totalStockIn);
      await addBatchStock(c.env, batchId, 'warehouse', whId, totalStockIn);
      await run(c.env, `INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, batch_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        date, r.pid, 'warehouse', whId, totalStockIn, r.rate, r.amt, 'purchase', 'purchase', purchaseId, r.freeQty > 0 ? `Stock received (+${r.freeQty} free)` : 'Stock received', batchId, c.get('user').id, new Date().toISOString());
    }
    const lines = [
      { account: '1200', debit: total },
      { account: '2000', partyType: 'supplier', partyId: num(b.supplier_id) || null, credit: total },
    ];
    if (paid > 0) {
      lines.push({ account: '2000', partyType: 'supplier', partyId: num(b.supplier_id) || null, debit: paid });
      lines.push({ account: '1000', credit: paid });
    }
    await postJournal(c.env, { date, refType: 'purchase', refId: purchaseId, narration: `Stock purchase ${b.invoice_no || ''}`.trim(), lines, userId: c.get('user').id });
    await logAction(c.env, c.get('user').id, c.get('user').username, 'stock.purchase', `Purchase #${purchaseId} ${money(total)}`);
    return backWith(c, '/inventory?tab=purchase', 'ok', `Stock received. Value ${money(total)}.`);
  });

  app.post('/inventory/purchase-return', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const date = String(b.date || todayPK());
    const batchId = num(b.batch_id);
    const qty = num(b.qty);
    if (!batchId || qty <= 0) return backWith(c, '/inventory?tab=purchasereturn', 'err', 'Select a batch and quantity.');
    const batch = await one(c.env, 'SELECT * FROM batches WHERE id = ?', batchId);
    if (!batch) return backWith(c, '/inventory?tab=purchasereturn', 'err', 'Batch not found.');
    const avail = await batchStockQty(c.env, batchId, 'warehouse', 1);
    if (qty > avail) return backWith(c, '/inventory?tab=purchasereturn', 'err', `Not enough stock. Available: ${avail}.`);
    const rate = num(batch.purchase_rate || 0) || 0;
    // get product rate
    const prod = await one(c.env, 'SELECT purchase_rate FROM products WHERE id = ?', batch.product_id);
    const pr = num(prod?.purchase_rate);
    const amountVal = r2(qty * pr);
    await addBatchStock(c.env, batchId, 'warehouse', 1, -qty);
    await addStock(c.env, batch.product_id, 'warehouse', 1, -qty);
    const prId = (await run(c.env, 'INSERT INTO purchase_returns (date, supplier_id, product_id, batch_id, qty, rate, amount, reason, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      date, num(b.supplier_id) || null, batch.product_id, batchId, qty, pr, amountVal, b.reason || '', c.get('user').id, new Date().toISOString())).meta.last_row_id;
    await run(c.env, `INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, ref_id, narration, batch_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      date, batch.product_id, 'warehouse', 1, -qty, pr, amountVal, 'purchase_return', 'purchase_return', prId, 'Returned to manufacturer', batchId, c.get('user').id, new Date().toISOString());
    await logAction(c.env, c.get('user').id, c.get('user').username, 'purchase.return', `Return #${prId} qty ${qty}`);
    return backWith(c, '/inventory?tab=purchasereturn', 'ok', `Purchase return created. Qty ${qty} removed from stock.`);
  });

  app.post('/inventory/adjust', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    const type = String(b.type);
    const isBajFault = type === 'batch_fault' || type === 'baj_fault';
    const date = String(b.date || todayPK());
    const month = date.slice(0, 7);
    // Month locking: closed months cannot accept new leakage entries
    if (type === 'leakage') {
      const monthStatus = await one(c.env, 'SELECT status FROM leakage_months WHERE month = ?', month);
      if (monthStatus && monthStatus.status === 'closed') {
        return backWith(c, '/inventory?tab=adjust', 'err', `Month ${month} is closed/locked. Leakage for closed months cannot be changed.`);
      }
    }
    let qn = num(b.qty);
    if (type === 'return') qn = Math.abs(qn);
    if (type === 'damage' || type === 'leakage' || type === 'wastage') qn = -Math.abs(qn);
    if (isBajFault) qn = num(b.qty); // keep sign: + pending, - cleared
    if (!qn) return backWith(c, '/inventory?tab=adjust', 'err', 'Quantity cannot be zero.');
    const locType = b.loc_type === 'van' ? 'van' : 'warehouse';
    const locId = locType === 'van' ? num(b.van_id) : num(b.warehouse_id, 1);
    if (!locId) return backWith(c, '/inventory?tab=adjust', 'err', 'Select a van or warehouse.');
    const product = await one(c.env, 'SELECT * FROM products WHERE id = ?', num(b.product_id));
    if (!product) return backWith(c, '/inventory?tab=adjust', 'err', 'Product not found.');
    const value = r2(Math.abs(qn) * num(product.purchase_rate));

    if (!isBajFault) {
      await addStock(c.env, product.id, locType, locId, qn);
      await run(c.env, `INSERT INTO stock_moves (date, product_id, loc_type, loc_id, qty, rate, value, type, ref_type, narration, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        date, product.id, locType, locId, qn, product.purchase_rate, value, type, 'adjustment', b.notes || '', c.get('user').id, new Date().toISOString());
      await postJournal(c.env, {
        date, refType: 'adjustment', narration: `${type} - ${product.name} (${qn})`,
        lines: qn > 0
          ? [{ account: locType === 'van' ? '1150' : '1200', partyType: locType === 'van' ? 'van' : null, partyId: locType === 'van' ? locId : null, debit: value },
             { account: '6030', credit: value }]
          : [{ account: '6030', debit: value },
             { account: locType === 'van' ? '1150' : '1200', partyType: locType === 'van' ? 'van' : null, partyId: locType === 'van' ? locId : null, credit: value }],
        userId: c.get('user').id,
      });
    }
    await run(c.env, 'INSERT INTO stock_adjustments (date, product_id, loc_type, loc_id, type, qty, rate, value, notes, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      date, product.id, locType, locId, type, qn, product.purchase_rate, value, b.notes || '', c.get('user').id, new Date().toISOString());
    await logAction(c.env, c.get('user').id, c.get('user').username, `stock.${type}`, `${product.name} qty ${qn}`);
    return backWith(c, '/inventory?tab=adjust', 'ok', 'Stock adjustment posted.');
  });

  app.post('/inventory/warehouse', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    if (!b.name) return backWith(c, '/inventory?tab=adjust', 'err', 'Warehouse name is required.');
    await run(c.env, 'INSERT INTO warehouses (name, address) VALUES (?,?)', String(b.name), b.address || '');
    return backWith(c, '/inventory?tab=adjust', 'ok', 'Warehouse added.');
  });

  // ---------------- CUSTOMERS ----------------
  app.get('/customers', async (c) => {
    const user = c.get('user');
    const search = String(c.req.query('q') || '').trim();
    const routeFilter = String(c.req.query('route') || '').trim();
    const statusFilter = String(c.req.query('status') || '').trim();
    const showForm = c.req.query('new') === '1';
    const routes = await q(c.env, `SELECT r.id, r.name, a.name AS area FROM routes r LEFT JOIN areas a ON a.id = r.area_id ORDER BY r.name`);
    const routeOptions = routes.map((r) => [r.id, r.name]);

    const allCustomers = await q(c.env, `SELECT cu.*, r.name AS route_name, a.name AS area_name,
        COALESCE((SELECT SUM(jl.debit - jl.credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) AS balance,
        COALESCE((SELECT SUM(total-credit) FROM sales WHERE customer_id=cu.id AND date = ?),0) AS today_sales
      FROM customers cu LEFT JOIN routes r ON r.id = cu.route_id LEFT JOIN areas a ON a.id = r.area_id
      ORDER BY cu.name`, todayPK());

    const customers = allCustomers.filter((cu) => {
      const hay = `${cu.name} ${cu.code} ${cu.phone || ''} ${cu.shop_name || ''}`.toLowerCase();
      if (search && !hay.includes(search.toLowerCase())) return false;
      if (routeFilter && String(cu.route_id) !== routeFilter) return false;
      const bal = num(cu.balance);
      const limit = num(cu.credit_limit);
      const over = limit > 0 && bal > limit;
      if (statusFilter === 'active' && !cu.active) return false;
      if (statusFilter === 'inactive' && cu.active) return false;
      if (statusFilter === 'over' && !over) return false;
      return true;
    });

    const totalOutstanding = r2(customers.reduce((t, x) => t + num(x.balance), 0));

    const form = html`<form method="post" action="/customers">
      <div class="formgrid">
        ${field('Customer Name', 'name', { required: true, placeholder: 'Al-Madina Store' })}
        ${field('Shop Name', 'shop_name', { placeholder: 'Al-Madina Store' })}
        ${field('Phone', 'phone', { placeholder: '0321-1234567' })}
        ${field('Address', 'address', { placeholder: 'Main Boulevard' })}
        ${selectField('Route', 'route_id', routeOptions, { blank: 'Select route', required: true })}
        ${field('Opening Balance', 'opening_balance', { type: 'number', step: '0.01', value: 0 })}
        ${field('Credit Limit', 'credit_limit', { type: 'number', step: '0.01', value: 0 })}
        ${field('Discount %', 'discount_pct', { type: 'number', step: '0.01', value: 0 })}
      </div>
      <div class="formfoot"><a class="btn" href="/customers">Cancel</a><button class="btn primary" type="submit">Register Customer</button></div>
    </form>`;

    const rows = customers.map((cu) => {
      const bal = num(cu.balance);
      const limit = num(cu.credit_limit);
      const over = limit > 0 && bal > limit;
      const status = over ? ['Over Limit', 'bad'] : cu.active ? ['Active', 'ok'] : ['Inactive', 'mute'];
      return html`<tr>
        <td><span class="codepill">${cu.code}</span></td>
        <td><a href="/customers/${cu.id}"><b>${cu.name}</b></a></td>
        <td class="small">${cu.phone || '-'}</td>
        <td>${cu.route_name || '-'}</td>
        <td class="num mono">${money(bal)}</td>
        <td class="num mono">${limit ? money(limit) : 'No limit'}</td>
        <td class="num mono">${amount(cu.discount_pct)}%</td>
        <td>${badge(status[0], status[1] + ' round')}</td>
        <td class="no-print"><a class="btn sm" href="/customers/${cu.id}">${raw(iconSvg('accounts'))} Ledger</a></td>
      </tr>`;
    });

    const qs = new URLSearchParams();
    if (search) qs.set('q', search);
    if (routeFilter) qs.set('route', routeFilter);
    if (statusFilter) qs.set('status', statusFilter);

    return c.html(layout({
      user, active: '/customers', title: 'Customers & Area',
      subtitle: 'Manage your customers, market and sales areas',
      hero: true, heroIcon: 'customers',
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions: html`<a class="btn primary" href="/customers?new=1${qs.toString() ? '&' + qs.toString() : ''}">${raw(iconSvg('customers'))}Register Customer</a>`.toString(),
      children: html`
        ${showForm ? html`<div style="margin-bottom:16px">${card('Register Customer', form, { hint: 'Opening balance posts to the customer ledger' })}</div>` : ''}
        <div class="grid g4" style="margin-bottom:16px">
          ${stat('Customers', String(customers.length), '', '')}
          ${stat('Market Outstanding', money(totalOutstanding), '', 'red')}
          ${stat('Over-limit Accounts', String(customers.filter((x) => num(x.credit_limit) > 0 && num(x.balance) > num(x.credit_limit)).length), '', '')}
          ${stat('Today Counter Sales', money(customers.reduce((t, x) => t + num(x.today_sales), 0)), '', 'green')}
        </div>
        <section class="panel">
          <div class="panel-heading dir-head">
            <div class="ph-main"><div class="panel-icon">${raw(iconSvg('customers'))}</div><div><h2>Customer Directory</h2><p>View and manage all customers</p></div></div>
            <form method="get" action="/customers" class="catbar no-print" role="search">
              <label class="catsearch">${raw(iconSvg('search'))}<input class="input" name="q" value="${search}" placeholder="Search by name, code or phone..." aria-label="Search by name, code or phone" /></label>
              <select class="input" name="route" onchange="this.form.submit()" aria-label="Route">
                <option value="">All Routes</option>
                ${routes.map((r) => html`<option value="${r.id}" ${String(r.id) === routeFilter ? raw('selected') : ''}>${r.name}</option>`)}
              </select>
              <select class="input" name="status" onchange="this.form.submit()" aria-label="Status">
                <option value="">All Status</option>
                <option value="active" ${statusFilter === 'active' ? raw('selected') : ''}>Active</option>
                <option value="inactive" ${statusFilter === 'inactive' ? raw('selected') : ''}>Inactive</option>
                <option value="over" ${statusFilter === 'over' ? raw('selected') : ''}>Over limit</option>
              </select>
              <button class="btn sm" type="submit">${raw(iconSvg('search'))} Search</button>
              ${(search || routeFilter || statusFilter) ? html`<a class="btn sm" href="/customers">Clear</a>` : ''}
            </form>
          </div>
          <div class="table-wrap"><table class="table"><thead>${tableHead(['Code', 'Customer / Shop', 'Phone', 'Route', ['Outstanding (Rs)', 'num'], ['Credit Limit (Rs)', 'num'], 'Discount', 'Status', 'Ledger'])}</thead>
            <tbody>${rows.length ? rows : html`<tr><td colspan="9"><div class="empty-state">${raw(iconSvg('customers'))}<b>No records found.</b><span>No customers match your filter.</span></div></td></tr>`}</tbody></table></div>
          <div class="catfoot">${customers.length ? `Showing 1–${customers.length} of ${customers.length}${(search || routeFilter || statusFilter) ? ` (filtered from ${allCustomers.length})` : ''} customers` : `No customers match. ${allCustomers.length} total.`}</div>
        </section>`,
    }));
  });

  app.post('/customers', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    if (!b.name || !b.route_id) return backWith(c, '/customers', 'err', 'Name and route are required.');
    const count = (await one(c.env, 'SELECT COUNT(*) AS n FROM customers'))?.n || 0;
    const code = 'C-' + String(count + 1).padStart(3, '0');
    const opening = r2(num(b.opening_balance));
    let id;
    try {
      id = (await run(c.env, `INSERT INTO customers (code, name, shop_name, phone, address, route_id, opening_balance, credit_limit, discount_pct, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,1,?)`,
        code, String(b.name).trim(), b.shop_name || '', b.phone || '', b.address || '', num(b.route_id), opening, num(b.credit_limit), num(b.discount_pct), new Date().toISOString())).meta.last_row_id;
    } catch {
      return backWith(c, '/customers', 'err', 'Could not save customer. Try again.');
    }
    if (opening > 0) {
      await postJournal(c.env, {
        date: todayPK(), refType: 'customer_opening', refId: id, narration: `Opening balance ${code} ${b.name}`,
        lines: [
          { account: '1100', partyType: 'customer', partyId: id, debit: opening },
          { account: '3000', credit: opening },
        ], userId: c.get('user').id,
      });
    }
    await logAction(c.env, c.get('user').id, c.get('user').username, 'customer.create', `${code} ${b.name}`);
    return backWith(c, '/customers', 'ok', `Customer ${code} registered.`);
  });

  app.get('/customers/:id', async (c) => {
    const user = c.get('user');
    const id = num(c.req.param('id'));
    const cu = await one(c.env, `SELECT cu.*, r.name AS route_name, a.name AS area_name FROM customers cu
      LEFT JOIN routes r ON r.id = cu.route_id LEFT JOIN areas a ON a.id = r.area_id WHERE cu.id = ?`, id);
    if (!cu) return c.notFound();
    const balance = await partyBalance(c.env, '1100', 'customer', id);
    const aging = await customerAging(c.env, id);
    const ledgerRaw = await q(c.env, `SELECT jl.*, j.ref_type, j.ref_id, j.narration FROM journal_lines jl JOIN journal j ON j.id = jl.journal_id
      WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=? ORDER BY jl.date ASC, jl.id ASC LIMIT 200`, id);
    let runBal = 0;
    const ledger = ledgerRaw.map((l) => {
      runBal = r2(runBal + num(l.debit) - num(l.credit));
      return { ...l, running_balance: runBal };
    }).reverse();
    const sales = await q(c.env, 'SELECT * FROM sales WHERE customer_id = ? ORDER BY date DESC, id DESC LIMIT 20', id);
    const payments = await q(c.env, 'SELECT * FROM payments WHERE customer_id = ? ORDER BY date DESC, id DESC LIMIT 20', id);
    const settlements = await q(c.env, `SELECT s.*, v.number FROM settlement_credits sc JOIN settlements s ON s.id = sc.settlement_id
      LEFT JOIN vans v ON v.id=s.van_id WHERE sc.customer_id = ? ORDER BY s.date DESC LIMIT 10`, id);

    const pfField = (label, inner, req = false) => html`<div class="pf-field"><label>${label}${req ? raw('<i>*</i>') : ''}</label>${inner}</div>`;

    const ledgerPanel = html`<section class="panel purchase-panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('accounts'))}</div><div><h2>Party Ledger</h2><p>All debit and credit entries</p></div></div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['Date', 'Particulars', 'Reference', ['Debit', 'num'], ['Credit', 'num'], ['Balance', 'num']])}</thead>
        <tbody>${ledger.length ? ledger.map((l) => html`<tr><td>${niceDate(l.date)}</td><td>${l.narration || l.ref_type}</td>
          <td class="small muted">${l.ref_type}${l.ref_id ? ' #' + l.ref_id : ''}</td>
          <td class="num mono">${l.debit ? amount(l.debit) : '-'}</td><td class="num mono">${l.credit ? amount(l.credit) : '-'}</td>
          <td class="num mono">${amount(l.running_balance)}</td></tr>`) : html`<tr><td colspan="6"><div class="empty-state">${raw(iconSvg('accounts'))}<b>No records found.</b><span>Ledger entries will appear here after sales or receipts.</span></div></td></tr>`}</tbody></table></div>
    </section>`;

    const settlementPanel = html`<section class="panel purchase-panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('settlement'))}</div><div><h2>Credit Sales from Van Settlement</h2><p>Credit sales recovered through van slips</p></div></div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['Date', 'Van', ['Credit Amount', 'num'], 'Settlement'])}</thead>
        <tbody>${settlements.length ? settlements.map((s) => html`<tr><td>${niceDate(s.date)}</td><td>${s.number}</td>
          <td class="num mono">${money(num(s.credit_sales))}</td><td><a class="btn sm" href="/settlement/${s.id}">${raw(iconSvg('eye'))} View Slip</a></td></tr>`) : html`<tr><td colspan="4"><div class="empty-state">${raw(iconSvg('settlement'))}<b>No records found.</b><span>Van credit sales will appear here after settlement.</span></div></td></tr>`}</tbody></table></div>
    </section>`;

    const receivePanel = html`<section class="panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('cash'))}</div><div><h2>Receive Payment</h2><p>Post a cash or bank receipt</p></div></div>
      <form method="post" action="/customers/${id}/payment">
        <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:14px">
          ${pfField('Date', html`<input class="control" type="date" name="date" value="${todayPK()}" required />`, true)}
        </div>
        <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:14px">
          ${pfField('Amount', html`<input class="control" type="number" step="0.01" min="0" name="amount" required placeholder="0" />`, true)}
        </div>
        <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:14px">
          ${pfField('Mode', html`<select class="control" name="mode"><option value="cash">Cash</option><option value="bank">Bank</option></select>`)}
        </div>
        <div class="pf-row r1" style="grid-template-columns:1fr;margin-bottom:4px">
          ${pfField('Reference', html`<input class="control" type="text" name="ref" placeholder="Receipt / cheque no" autocomplete="off" />`)}
        </div>
        <div class="form-footer">
          <span class="small muted">Outstanding ${money(balance)}</span>
          <button class="primary recv-btn" type="submit">${raw(iconSvg('receipt'))} Post Receipt</button>
        </div>
      </form>
    </section>`;

    const agingPanel = html`<section class="panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('reports'))}</div><div><h2>Outstanding Aging</h2><p>Balance by age of invoice</p></div></div>
      <div class="pos-sum">
        <div><span>0 – 30 days</span><b>${money(aging.current)}</b></div>
        <div><span>31 – 60 days</span><b>${money(aging.d30)}</b></div>
        <div><span>61 – 90 days</span><b>${money(aging.d60)}</b></div>
        <div><span>91 – 180 days</span><b>${money(aging.d90)}</b></div>
        <div><span>Above 180 days</span><b>${money(aging.old)}</b></div>
        <div style="border-top:1px solid #f2e6e8;padding-top:8px;margin-top:3px"><span class="strong">Total</span><b>${money(balance)}</b></div>
      </div>
    </section>`;

    const paymentPanel = html`<section class="panel purchase-panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('receipt'))}</div><div><h2>Payment History</h2><p>Recent receipts from this customer</p></div></div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['Date', ['Amount', 'num'], 'Mode', 'Ref'])}</thead>
        <tbody>${payments.length ? payments.map((p) => html`<tr><td>${niceDate(p.date)}</td><td class="num mono">${money(p.amount)}</td><td>${p.mode}</td><td class="small muted">${p.ref || '-'}</td></tr>`) : html`<tr><td colspan="4"><div class="empty-state">${raw(iconSvg('receipt'))}<b>No records found.</b><span>Customer receipts will appear here.</span></div></td></tr>`}</tbody></table></div>
    </section>`;

    const salesPanel = html`<section class="panel purchase-panel">
      <div class="panel-heading"><div class="panel-icon">${raw(iconSvg('pos'))}</div><div><h2>Counter Sales History</h2><p>Counter invoices for this customer</p></div></div>
      <div class="table-wrap"><table class="table"><thead>${tableHead(['Invoice', 'Date', ['Total', 'num'], ['Paid', 'num'], ['Credit', 'num'], 'Mode'])}</thead>
        <tbody>${sales.length ? sales.map((s) => html`<tr><td class="mono">${s.invoice_no}</td><td>${niceDate(s.date)}</td>
          <td class="num mono">${money(s.total)}</td><td class="num mono">${money(s.paid)}</td><td class="num mono">${money(s.credit)}</td><td>${s.payment_mode}</td></tr>`) : html`<tr><td colspan="6"><div class="empty-state">${raw(iconSvg('pos'))}<b>No records found.</b><span>Counter sale invoices for this customer will appear here.</span></div></td></tr>`}</tbody></table></div>
    </section>`;

    return c.html(layout({
      user, active: '/customers', title: cu.name, subtitle: `${cu.code} · ${cu.route_name || 'No route'} · ${cu.area_name || ''}`,
      hero: true, heroIcon: 'customers',
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions: html`<a class="btn primary" href="/customers">← All Customers</a>`.toString(),
      children: html`
        <div class="grid g4" style="margin-bottom:16px">
          ${stat('Outstanding Balance', money(balance), 'Current receivable', balance > 0 ? 'red' : 'green')}
          ${stat('Credit Limit', cu.credit_limit ? money(cu.credit_limit) : 'Not set', cu.credit_limit ? `Available ${money(Math.max(0, num(cu.credit_limit) - balance))}` : 'Cash only', 'blue')}
          ${stat('Discount', amount(cu.discount_pct) + '%', 'On every sale', '')}
          ${stat('Opening Balance', money(cu.opening_balance), 'At registration', '')}
        </div>
        <div class="grid g23">
          <div class="grid">
            ${ledgerPanel}
            ${settlementPanel}
          </div>
          <div class="grid">
            ${receivePanel}
            ${agingPanel}
            ${paymentPanel}
          </div>
        </div>
        ${salesPanel}`,
    }));
  });

  app.post('/customers/:id/payment', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const id = num(c.req.param('id'));
    const b = await c.req.parseBody();
    const amt = r2(num(b.amount));
    const balance = await partyBalance(c.env, '1100', 'customer', id);
    if (amt <= 0) return backWith(c, `/customers/${id}`, 'err', 'Enter a payment amount.');
    if (amt > balance + 0.01) return backWith(c, `/customers/${id}`, 'err', `Payment is more than the outstanding balance (${money(balance)}).`);
    const date = String(b.date || todayPK());
    const mode = b.mode === 'bank' ? 'bank' : 'cash';
    const payId = (await run(c.env, 'INSERT INTO payments (date, customer_id, amount, mode, ref, notes, source, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      date, id, amt, mode, b.ref || '', 'Customer receipt', 'counter', c.get('user').id, new Date().toISOString())).meta.last_row_id;
    await postJournal(c.env, {
      date, refType: 'receipt', refId: payId, narration: `Payment received - ${b.ref || mode}`,
      lines: [
        { account: mode === 'bank' ? '1010' : '1000', debit: amt },
        { account: '1100', partyType: 'customer', partyId: id, credit: amt },
      ], userId: c.get('user').id,
    });
    await logAction(c.env, c.get('user').id, c.get('user').username, 'recovery.receipt', `Customer #${id} ${money(amt)}`);
    return backWith(c, `/customers/${id}`, 'ok', `Payment of ${money(amt)} posted. Receipt #${payId}.`);
  });

  // ---------------- VANS & SALESMEN ----------------
  app.get('/vans', async (c) => {
    const user = c.get('user');
    const today = todayPK();
    const vans = await q(c.env, 'SELECT * FROM vans ORDER BY number');
    const salesmen = await q(c.env, 'SELECT * FROM salesmen ORDER BY name');
    const routes = await q(c.env, 'SELECT r.id, r.name, a.name AS area FROM routes r LEFT JOIN areas a ON a.id=r.area_id ORDER BY r.name');
    const vansView = [];
    for (const v of vans) {
      const asg = await assignmentFor(c.env, today, v.id);
      vansView.push({
        ...v,
        salesman: asg?.salesman_name || '-',
        route: asg?.route_name || '-',
        outstanding: asg ? await partyBalance(c.env, '1300', 'salesman', asg.salesman_id) : 0,
        stock: await stockValue(c.env, 'van', v.id),
      });
    }
    const vanRows = vansView.map((v) => html`<tr>
      <td><b>${v.number}</b><div class="small muted">${v.model || ''}</div></td>
      <td>${v.salesman}</td><td>${v.route}</td>
      <td class="num mono">${money(v.stock)}</td>
      <td class="num mono">${money(v.outstanding)}</td>
      <td>${v.active ? badge('Active', 'ok') : badge('Inactive', 'mute')}</td>
      <td class="no-print"><a class="btn sm" href="/vans/${v.id}">Details</a> <a class="btn sm" href="/issuance?van=${v.id}">Issue</a></td>
    </tr>`);

    const smRows = [];
    for (const s of salesmen) {
      smRows.push(html`<tr><td>${s.name}<div class="small muted">${s.phone || ''}</div></td>
      <td class="num mono">${money(await partyBalance(c.env, '1300', 'salesman', s.id))}</td>
      <td>${s.active ? badge('Active', 'ok') : badge('Inactive', 'mute')}</td></tr>`);
    }

    return c.html(layout({
      user, active: '/vans', title: 'Van & Salesman Management',
      subtitle: 'Fleet, salesmen, route assignment, rotation and van ledgers',
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`
        <div class="grid g4" style="margin-bottom:16px">
          ${stat('Vans', String(vans.length), 'Registered vehicles', '')}
          ${stat('Salesmen', String(salesmen.length), 'Field staff', 'blue')}
          ${stat('Van Stock Value', money(vansView.reduce((t, v) => t + v.stock, 0)), 'Loaded stock', 'green')}
          ${stat('Salesman Outstanding', money(vansView.reduce((t, v) => t + v.outstanding, 0)), 'Receivable from staff', 'red')}
        </div>
        <div class="grid g23">
          ${card('Van Fleet & Assignment', html`<table class="table"><thead>${tableHead(['Van', 'Salesman (today)', 'Route', ['Stock Value', 'num'], ['Outstanding', 'num'], 'Status', ''])}</thead>
            <tbody>${vanRows.length ? vanRows : emptyRow(7)}</tbody></table>`, { tight: true })}
          ${card('Assign Van to Salesman', html`<form method="post" action="/vans/assign">
            <div class="grid">${field('Date', 'date', { type: 'date', value: today, required: true })}
            ${selectField('Van', 'van_id', vans.map((v) => [v.id, v.number]), { required: true })}
            ${selectField('Salesman', 'salesman_id', salesmen.map((s) => [s.id, s.name]), { required: true })}
            ${selectField('Route', 'route_id', routes.map((r) => [r.id, `${r.name} (${r.area || ''})`]), { required: true })}</div>
            <div class="formfoot"><button class="btn primary" type="submit">Save Assignment</button></div></form>`, { hint: 'Salesman rotation is applied from the selected date' })}
        </div>
        <div style="height:16px"></div>
        <div class="grid g2">
          ${card('Salesmen & Ledger Balance', html`<table class="table"><thead>${tableHead(['Salesman', ['Outstanding', 'num'], 'Status'])}</thead><tbody>${smRows.length ? smRows : emptyRow(3)}</tbody></table>`, { tight: true })}
          <div class="grid">
            ${card('Register Van', html`<form method="post" action="/vans"><div class="formgrid">${field('Van Number', 'number', { required: true, placeholder: 'Van 05' })}${field('Model', 'model', { placeholder: 'Suzuki Bolan' })}</div>
              <div class="formfoot"><button class="btn dark" type="submit">Add Van</button></div></form>`)}
            ${card('Register Salesman', html`<form method="post" action="/salesmen"><div class="formgrid">${field('Name', 'name', { required: true })}${field('Phone', 'phone', {})}</div>
              <div class="formfoot"><button class="btn dark" type="submit">Add Salesman</button></div></form>`)}
          </div>
        </div>`,
    }));
  });

  app.post('/vans', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    if (!b.number) return backWith(c, '/vans', 'err', 'Van number is required.');
    try {
      await run(c.env, 'INSERT INTO vans (number, model, active) VALUES (?,?,1)', String(b.number).trim(), b.model || '');
    } catch {
      return backWith(c, '/vans', 'err', 'This van number already exists.');
    }
    return backWith(c, '/vans', 'ok', 'Van registered.');
  });

  app.post('/salesmen', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    if (!b.name) return backWith(c, '/vans', 'err', 'Salesman name is required.');
    await run(c.env, 'INSERT INTO salesmen (name, phone, active) VALUES (?,?,1)', String(b.name).trim(), b.phone || '');
    return backWith(c, '/vans', 'ok', 'Salesman registered.');
  });

  app.post('/vans/assign', async (c) => {
    const denied = guard(c);
    if (denied) return denied;
    const b = await c.req.parseBody();
    if (!b.van_id || !b.salesman_id || !b.route_id) return backWith(c, '/vans', 'err', 'Van, salesman and route are required.');
    await run(c.env, 'INSERT INTO assignments (date, van_id, salesman_id, route_id, created_at) VALUES (?,?,?,?,?)',
      String(b.date || todayPK()), num(b.van_id), num(b.salesman_id), num(b.route_id), new Date().toISOString());
    await logAction(c.env, c.get('user').id, c.get('user').username, 'van.assign', `Van ${b.van_id} → salesman ${b.salesman_id}`);
    return backWith(c, '/vans', 'ok', 'Van and salesman assignment saved.');
  });

  app.get('/vans/:id', async (c) => {
    const user = c.get('user');
    const id = num(c.req.param('id'));
    const van = await one(c.env, 'SELECT * FROM vans WHERE id = ?', id);
    if (!van) return c.notFound();
    const asg = await assignmentFor(c.env, todayPK(), id);
    const stockRows = await q(c.env, `SELECT p.sku, p.name, s.qty, p.purchase_rate, p.sale_rate FROM stock s JOIN products p ON p.id=s.product_id
      WHERE s.loc_type='van' AND s.loc_id=? AND s.qty <> 0 ORDER BY p.name`, id);
    const ledger = await q(c.env, `SELECT jl.*, j.narration, j.ref_type FROM journal_lines jl JOIN journal j ON j.id=jl.journal_id
      WHERE jl.account_code='1150' AND jl.party_type='van' AND jl.party_id=? ORDER BY jl.date DESC, jl.id DESC LIMIT 100`, id);
    const settlements = await q(c.env, 'SELECT * FROM settlements WHERE van_id=? ORDER BY date DESC LIMIT 15', id);
    const vanStockValue = r2(stockRows.reduce((t, s) => t + num(s.qty) * num(s.purchase_rate), 0));

    return c.html(layout({
      user, active: '/vans', title: `${van.number} · Van Ledger`,
      subtitle: `${van.model || ''} · Salesman ${asg?.salesman_name || '-'} · Route ${asg?.route_name || '-'}`,
      actions: html`<a class="btn" href="/vans">← All Vans</a>`.toString(),
      children: html`
        <div class="grid g3" style="margin-bottom:16px">
          ${stat('Van Stock Value', money(vanStockValue), 'At cost', 'blue')}
          ${stat('Salesman Outstanding', money(asg ? await partyBalance(c.env, '1300', 'salesman', asg.salesman_id) : 0), asg?.salesman_name || '-', 'red')}
          ${stat('Settlements', String(settlements.length), 'Recent 15 shown', 'green')}
        </div>
        <div class="grid g2">
          ${card('Stock On Van', html`<table class="table"><thead>${tableHead(['Product', ['Qty', 'num'], ['Cost', 'num'], ['Sale Rate', 'num'], ['Value', 'num']])}</thead>
            <tbody>${stockRows.length ? stockRows.map((s) => html`<tr><td>${s.name}<div class="small muted">${s.sku}</div></td>
              <td class="num mono">${amount(s.qty)}</td><td class="num mono">${amount(s.purchase_rate)}</td><td class="num mono">${amount(s.sale_rate)}</td>
              <td class="num mono">${money(num(s.qty) * num(s.purchase_rate))}</td></tr>`) : emptyRow(5, 'No stock on this van.')}</tbody></table>`, { tight: true })}
          ${card('Van Stock Ledger', html`<table class="table"><thead>${tableHead(['Date', 'Particulars', ['Debit', 'num'], ['Credit', 'num']])}</thead>
            <tbody>${ledger.length ? ledger.map((l) => html`<tr><td>${niceDate(l.date)}</td><td>${l.narration}</td>
              <td class="num mono">${l.debit ? amount(l.debit) : '-'}</td><td class="num mono">${l.credit ? amount(l.credit) : '-'}</td></tr>`) : emptyRow(4)}</tbody></table>`, { tight: true })}
        </div>
        <div style="height:16px"></div>
        ${card('Van Settlements', html`<table class="table"><thead>${tableHead(['Date', 'Salesman', ['Sales', 'num'], ['Cash', 'num'], ['Credit', 'num'], ['Closing', 'num'], 'Status', ''])}</thead>
          <tbody>${settlements.length ? settlements.map((s) => html`<tr><td>${niceDate(s.date)}</td><td>${asg?.salesman_name || '-'}</td>
            <td class="num mono">${money(s.sales_value)}</td><td class="num mono">${money(s.cash_sales)}</td><td class="num mono">${money(s.credit_sales)}</td>
            <td class="num mono">${money(s.closing_balance)}</td><td>${statusBadge(s.status)}</td><td><a class="btn sm" href="/settlement/${s.id}">Slip</a></td></tr>`) : emptyRow(8)}</tbody></table>`, { tight: true })}`,
    }));
  });
}
