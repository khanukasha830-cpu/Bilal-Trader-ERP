import { html, raw } from 'hono/html';
import { q, one, r2, todayPK, shiftDate, partyBalance } from '../db.js';
import { num, money, amount, niceDate, backWith, overdueBills } from '../lib.js';
import { layout, card, stat, badge, tableHead, emptyRow, statusBadge, iconSvg } from '../ui.js';
import { signIn, signOut } from '../auth.js';

export const LOGIN_CSS = `:root{--ink:#291821;--muted:#786a73;--red:#a52c43;--line:#efdee1;--wine:#641e30;--wine-dark:#421421}
*{box-sizing:border-box}body{margin:0;font-family:"DM Sans",Inter,"Segoe UI",Arial,sans-serif;background:#fff9f6;color:var(--ink);min-height:100vh}button,input{font:inherit}
.page{min-height:100vh;display:flex;flex-direction:column;padding:28px 36px}
.brand{display:flex;align-items:center;gap:11px;width:max-content}.brand-icon{width:44px;height:44px;border-radius:10px;background:linear-gradient(135deg,#f05c68,#a51e3a);color:#fff;font-weight:800;display:grid;place-items:center;letter-spacing:-1px;box-shadow:0 5px 15px #240b1744}.brand-name{font-size:23px;font-weight:750;line-height:1.1;letter-spacing:-.6px}.brand-sub{color:var(--muted);font-size:12px;margin-top:3px}
.wrap{flex:1;display:grid;place-items:center;padding:32px 0}
.card{width:min(100%,640px);background:#fff;border:1px solid #e6e7ea;border-radius:18px;padding:clamp(34px,5vw,58px);box-shadow:0 24px 60px rgba(17,24,39,.10),0 2px 6px rgba(17,24,39,.04)}
h1{font-family:\"Playfair Display\",serif;font-size:clamp(28px,2.6vw,40px);line-height:1.15;font-weight:700;letter-spacing:-1.2px;margin:0 0 12px;color:var(--wine)}.sub{font-size:16px;color:var(--muted);line-height:1.5;margin:0}
form{margin-top:34px}.field{margin-bottom:22px}.field label{font-size:14px;font-weight:650;display:block;margin-bottom:9px}
.field input{border:1px solid var(--line);height:56px;border-radius:10px;display:block;width:100%;outline:none;padding:0 16px;background:#fbfbfc;font-size:15px;color:var(--ink);transition:border-color .2s,box-shadow .2s,background .2s}
.field input::placeholder{color:#9aa0a8}.field input:hover{border-color:#c4c8ce}.field input:focus{border-color:var(--red);background:#fff;box-shadow:0 0 0 4px rgba(165,44,67,.12)}
.password{position:relative}.password input{padding-right:52px}.eye{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:40px;height:40px;display:grid;place-items:center;background:none;border:0;color:#6b7280;cursor:pointer;border-radius:8px;transition:background .2s,color .2s}.eye:hover{background:#f1f2f4;color:var(--ink)}.eye svg{width:20px;height:20px;display:block}
.submit{height:56px;background:linear-gradient(135deg,#a9364d,#762039);color:#fff;font-weight:700;font-size:16px;width:100%;border:0;border-radius:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;box-shadow:0 8px 18px #8d263c2b;transition:transform .2s,box-shadow .2s,transform .1s;margin-top:4px}
.submit:hover{transform:translateY(-2px);box-shadow:0 11px 22px #8d263c3b}.submit:active{transform:translateY(1px)}.submit svg{width:19px;height:19px}
.eye:focus-visible,.submit:focus-visible{outline:3px solid #e98c94;outline-offset:3px}
.help{font-size:14px;color:var(--muted);line-height:1.5;margin:22px 0 0}.help strong{color:var(--ink);font-weight:600}
.notice{display:none;font-size:13px;color:#9d1824;line-height:1.5;margin:14px 0 0;background:#fdecee;border:1px solid #f6c9ce;border-radius:8px;padding:10px 12px}.notice.visible{display:block}
.footer{font-size:12px;color:#8a9099;margin-top:20px}
@media(max-width:560px){.page{padding:20px 18px}.card{padding:28px 22px;border-radius:14px}.wrap{padding:24px 0}}`;

export function coreRoutes(app) {
  app.get('/login', (c) => {
    const err = c.req.query('err');
    const ok = c.req.query('ok');
    const noticeText = err || ok || '';
    const noticeClass = noticeText ? 'notice visible' : 'notice';
    return c.html(html`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Sign in | Bilal Trader</title><style>${raw(LOGIN_CSS)}</style></head>
<body><main class="page">
<header class="brand"><div class="brand-icon">BT</div><div><div class="brand-name">Bilal Trader</div><div class="brand-sub">Distribution ERP</div></div></header>
<div class="wrap">
<section class="card" aria-label="Employee login">
<h1>Sign in to your account</h1>
<p class="sub">Enter your company credentials to continue.</p>
<form id="login" method="post" action="/login">
<div class="field"><label for="username">Username</label><input id="username" name="username" autocomplete="username" placeholder="Enter your username" required autofocus></div>
<div class="field"><label for="password">Password</label><div class="password"><input id="password" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required><button class="eye" id="show" type="button" aria-label="Show password" aria-controls="password" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12Z"/><circle cx="12" cy="12" r="3.2"/></svg></button></div></div>
<button class="submit" type="submit">Sign in <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
<p id="notice" class="${noticeClass}" role="status" aria-live="polite">${noticeText}</p>
</form>
<p class="help">Need access? <strong>Contact your administrator.</strong></p>
</section>
</div>
<footer class="footer">Bilal Trader &middot; Distribution ERP</footer>
</main>
<script>
(function(){var btn=document.getElementById('show'),pw=document.getElementById('password');if(!btn||!pw)return;btn.addEventListener('click',function(){var t=pw.type==='password';pw.type=t?'text':'password';btn.setAttribute('aria-pressed',String(t));btn.setAttribute('aria-label',t?'Hide password':'Show password');btn.style.color=t?'#a52c43':'';});})();
</script>
</body></html>`);
  });

  app.post('/login', async (c) => {
    const f = await c.req.parseBody();
    const user = await signIn(c, f.username, f.password);
    if (!user) {
      const { logAction } = await import('../db.js');
      const failed = String(f.username || '').slice(0, 40);
      await logAction(c.env, null, failed, 'auth.failed', `Failed sign-in for ${failed}`);
      return backWith(c, '/login', 'err', 'Wrong username or password.');
    }
    const { logAction } = await import('../db.js');
    await logAction(c.env, user.id, user.username, 'auth.login', `${user.role} signed in`);
    return c.redirect('/');
  });

  app.post('/logout', async (c) => {
    await signOut(c);
    return c.redirect('/login?ok=' + encodeURIComponent('You are signed out.'));
  });

  const apiLogin = async (c) => {
    const f = await c.req.parseBody();
    const user = await signIn(c, f.username, f.password);
    if (!user) return c.json({ ok: false, error: 'Wrong username or password.' }, 401);
    const { logAction } = await import('../db.js');
    await logAction(c.env, user.id, user.username, 'auth.login', `${user.role} signed in`);
    return c.json({ ok: true, user: { id: user.id, username: user.username, name: user.name, role: user.role } });
  };
  app.post('/api/login', apiLogin);
  app.post('/api/logout', async (c) => {
    await signOut(c);
    return c.json({ ok: true });
  });

  app.get('/search', async (c) => {
    const user = c.get('user');
    const term = String(c.req.query('q') || '').trim();
    const like = `%${term}%`;
    const products = term ? await q(c.env, `SELECT id, name, sku FROM products WHERE name LIKE ? OR sku LIKE ? ORDER BY name LIMIT 8`, like, like) : [];
    const customers = term ? await q(c.env, `SELECT id, name, code, shop_name FROM customers WHERE name LIKE ? OR code LIKE ? OR shop_name LIKE ? OR phone LIKE ? ORDER BY name LIMIT 8`, like, like, like, like) : [];
    const vans = term ? await q(c.env, `SELECT id, number, model FROM vans WHERE number LIKE ? OR model LIKE ? ORDER BY number LIMIT 8`, like, like) : [];
    const salesmen = term ? await q(c.env, `SELECT id, name FROM salesmen WHERE name LIKE ? ORDER BY name LIMIT 8`, like) : [];
    const item = (href, label, sub) => html`<a href="${href}"><span><b>${label}</b>${sub ? html` <small>${sub}</small>` : ''}</span><span class="small muted">Open &rarr;</span></a>`;
    const sec = (title, rows) => card(title, html`<div class="searchres">${rows}</div>`);
    const none = !products.length && !customers.length && !vans.length && !salesmen.length;
    return c.html(layout({
      user, active: '/', title: 'Search',
      subtitle: term ? `Results for "${term}"` : 'Search products, customers, vans and salesmen.',
      children: term ? html`<div class="grid">
        ${products.length ? sec(`Products (${products.length})`, products.map((p) => item(`/products?edit=${p.id}`, p.name, p.sku))) : ''}
        ${customers.length ? sec(`Customers (${customers.length})`, customers.map((cu) => item(`/customers/${cu.id}`, cu.name, cu.code || cu.shop_name || ''))) : ''}
        ${vans.length ? sec(`Vans (${vans.length})`, vans.map((v) => item('/vans', v.number, v.model || ''))) : ''}
        ${salesmen.length ? sec(`Salesmen (${salesmen.length})`, salesmen.map((sm) => item('/vans', sm.name, 'Salesman'))) : ''}
        ${none ? card('No results', html`<div class="empty">Nothing matched "${term}". Try a different name or code.</div>`) : ''}
      </div>` : card('Global search', html`<div class="empty">Use the search box at the top to find products, customers, vans and salesmen.</div>`),
    }));
  });

  app.get('/alerts', async (c) => {
    const user = c.get('user');
    const today = todayPK();
    const drafts = await q(c.env, `SELECT st.id, st.date, st.closing_balance, v.number, sm.name AS salesman FROM settlements st
      LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id WHERE st.status='draft' ORDER BY st.date DESC LIMIT 10`);
    const unissued = await q(c.env, `SELECT v.id, v.number, v.model FROM vans v WHERE v.active=1
      AND v.id NOT IN (SELECT van_id FROM issuances WHERE date=?) ORDER BY v.number`, today);
    const lowStock = await q(c.env, `SELECT p.id, p.name, p.sku, COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) qty
      FROM products p WHERE p.active=1 ORDER BY qty ASC LIMIT 10`).then((r) => r.filter((x) => num(x.qty) < 100));
    const overLimit = await q(c.env, `SELECT cu.id, cu.name, cu.code, cu.credit_limit,
        COALESCE((SELECT SUM(jl.debit-jl.credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) AS bal
      FROM customers cu WHERE cu.active=1 AND cu.credit_limit > 0 ORDER BY bal DESC`).then((r) => r.filter((x) => num(x.bal) > num(x.credit_limit)));

    const draftTable = html`<table class="table"><thead>${tableHead(['Date', 'Van', 'Salesman', ['Closing', 'num'], ''])}</thead>
      <tbody>${drafts.length ? drafts.map((s) => html`<tr><td>${niceDate(s.date)}</td><td><b>${s.number}</b></td><td>${s.salesman || '-'}</td>
        <td class="num mono">${money(s.closing_balance)}</td><td><a class="btn sm primary" href="/settlement/${s.id}">Review &amp; post</a></td></tr>`) : emptyRow(5, 'No draft settlements.')}</tbody></table>`;

    const unissuedTable = html`<table class="table"><thead>${tableHead(['Van', 'Model', ''])}</thead>
      <tbody>${unissued.length ? unissued.map((v) => html`<tr><td><b>${v.number}</b></td><td class="small muted">${v.model || '-'}</td>
        <td><a class="btn sm" href="/issuance?van=${v.id}">Issue stock</a></td></tr>`) : emptyRow(3, 'All active vans have stock issued today.')}</tbody></table>`;

    const lowTable = html`<table class="table"><thead>${tableHead(['Product', ['Warehouse Qty', 'num'], ''])}</thead>
      <tbody>${lowStock.length ? lowStock.map((p) => html`<tr><td>${p.name}<div class="small muted">${p.sku || ''}</div></td>
        <td class="num mono">${amount(p.qty)}</td><td><a class="btn sm" href="/inventory?tab=purchase">Receive stock</a></td></tr>`) : emptyRow(3, 'Warehouse stock levels are healthy.')}</tbody></table>`;

    const overTable = html`<table class="table"><thead>${tableHead(['Customer', ['Outstanding', 'num'], ['Limit', 'num'], ''])}</thead>
      <tbody>${overLimit.length ? overLimit.map((cu) => html`<tr><td><a href="/customers/${cu.id}"><b>${cu.name}</b></a><div class="small muted">${cu.code}</div></td>
        <td class="num mono" style="color:var(--red)">${money(cu.bal)}</td><td class="num mono">${money(cu.credit_limit)}</td>
        <td><a class="btn sm" href="/customers/${cu.id}">Open ledger</a></td></tr>`) : emptyRow(4, 'No customer is over the credit limit.')}</tbody></table>`;

    const allClear = !drafts.length && !unissued.length && !lowStock.length && !overLimit.length;

    return c.html(layout({
      user, active: '/alerts', title: 'Alerts & Pending Tasks',
      subtitle: 'Everything that needs your attention today',
      children: html`
        ${allClear ? html`<div class="note">${raw(iconSvg('settlement'))}<div><b>All clear.</b> No pending tasks right now.</div></div>` : html`<div class="note">${raw(iconSvg('bell'))}<div>Open an item below to finish the work. Counts update automatically.</div></div>`}
        <div class="grid g2">
          ${card('Draft settlements to review', draftTable, { tight: true, hint: drafts.length ? `${drafts.length} draft(s) waiting` : 'Nothing pending' })}
          ${card('Vans without morning issuance', unissuedTable, { tight: true, hint: `Date: ${niceDate(today)}` })}
          ${card('Low warehouse stock (below 100)', lowTable, { tight: true, hint: 'Receive or adjust stock' })}
          ${card('Customers over credit limit', overTable, { tight: true, hint: 'Follow up for recovery' })}
        </div>`,
    }));
  });

  app.get('/', async (c) => {
    const user = c.get('user');
    const today = todayPK();

    let from = String(c.req.query('from') || '').trim();
    let to = String(c.req.query('to') || '').trim();
    const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
    if (!isDate(from)) from = shiftDate(today, -6);
    if (!isDate(to)) to = today;
    if (from > to) { const t = from; from = to; to = t; }

    const firstOfMonth = today.slice(0, 7) + '-01';

    const counter = await one(c.env, 'SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE date BETWEEN ? AND ?', from, to);
    const spot = await one(c.env, `SELECT COALESCE(SUM(sales_value),0) v, COALESCE(SUM(credit_sales),0) cr, COUNT(*) n FROM settlements WHERE date BETWEEN ? AND ? AND status='posted'`, from, to);
    const cash = await one(c.env, `SELECT COALESCE(SUM(debit-credit),0) v FROM journal_lines WHERE account_code='1000'`);
    const ar = await one(c.env, `SELECT COALESCE(SUM(debit-credit),0) v FROM journal_lines WHERE account_code='1100'`);
    const stockVal = await one(c.env, `SELECT COALESCE(SUM(s.qty*p.purchase_rate),0) v FROM stock s JOIN products p ON p.id=s.product_id WHERE s.loc_type='van'`);
    const drafts = await one(c.env, `SELECT COUNT(*) n FROM settlements WHERE status='draft'`);
    const unissued = await one(c.env, `SELECT COUNT(*) n FROM vans WHERE active=1 AND id NOT IN (SELECT van_id FROM issuances WHERE date = ?)`, to);
    const totalVans = await one(c.env, 'SELECT COUNT(*) n FROM vans WHERE active=1');

    const allDays = [];
    let cur = from;
    while (cur <= to) { allDays.push(cur); cur = shiftDate(cur, 1); }
    const days = allDays.length > 31 ? allDays.slice(-31) : allDays;

    const series = await q(c.env, `SELECT d.date,
        COALESCE((SELECT SUM(total) FROM sales WHERE date=d.date),0) +
        COALESCE((SELECT SUM(sales_value) FROM settlements WHERE date=d.date AND status='posted'),0) AS total
      FROM (SELECT date FROM sales WHERE date BETWEEN ? AND ? UNION SELECT date FROM settlements WHERE date BETWEEN ? AND ?) d
      ORDER BY d.date`, from, to, from, to);
    const dayMap = new Map(series.map((s) => [s.date, num(s.total)]));
    const dayTotals = days.map((d) => ({ date: d, total: dayMap.get(d) || 0 }));
    const maxTotal = Math.max(1, ...dayTotals.map((s) => s.total));
    const pow10 = Math.pow(10, Math.floor(Math.log10(maxTotal)));
    const niceMax = Math.ceil(maxTotal / pow10) * pow10 || 1;
    const shortDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const scaleLabels = [1, 0.75, 0.5, 0.25, 0].map((f) => amount(Math.round(niceMax * f)));
    const bars = dayTotals.map((s) => html`<div class="bar-col">
      ${s.total ? html`<div class="bar-val">${amount(s.total / 1000)}k</div>` : ''}
      <div class="bar ${s.date === to ? 'today' : ''}" style="height:${Math.max(2, (s.total / niceMax) * 100)}%"></div>
      <div class="bar-lbl">${shortDate(s.date)}</div>
    </div>`);

    const toVans = await q(c.env, `SELECT i.van_id, i.total_value, v.number, sm.name AS salesman,
        st.id AS settlement_id, st.status FROM issuances i LEFT JOIN vans v ON v.id=i.van_id
        LEFT JOIN salesmen sm ON sm.id=i.salesman_id LEFT JOIN settlements st ON st.issuance_id=i.id
      WHERE i.date=? ORDER BY v.number`, to);
    const recent = await q(c.env, `SELECT st.*, v.number, sm.name AS salesman FROM settlements st
      LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id
      WHERE st.date BETWEEN ? AND ? ORDER BY st.id DESC LIMIT 8`, from, to);
    const lowStock = await q(c.env, `SELECT p.name, p.sku, COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) qty
      FROM products p WHERE p.active=1 ORDER BY qty ASC LIMIT 6`);
    const topCustomers = await q(c.env, `SELECT cu.id, cu.name, COALESCE((SELECT SUM(debit-credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) bal
      FROM customers cu ORDER BY bal DESC LIMIT 6`);

    const vanCount = Math.max(1, num(totalVans?.n));
    const issuedCount = toVans.length;
    const notIssued = num(unissued?.n);
    const pending = num(drafts?.n);
    const issuedPct = Math.min(100, Math.round((issuedCount / vanCount) * 100));
    const maxQty = Math.max(1, ...lowStock.map((p) => num(p.qty)));

    const overdue = await overdueBills(c.env);
    const overdueTable = html`<table class="table"><thead>${tableHead(['Bill Date', 'Due Date', 'Status', 'Customer', 'Bill', ['Outstanding', 'num'], ''])}</thead>
      <tbody>${overdue.rows.length ? overdue.rows.slice(0, 4).map((b) => html`<tr><td>${niceDate(b.date)}</td>
        <td>${niceDate(b.dueDate)}</td><td>${badge(`Not received · ${b.daysLate} day(s) late`, 'bad')}</td>
        <td><a href="/customers/${b.customerId}"><b>${b.name}</b></a>${b.code ? html`<div class="small muted">${b.code}</div>` : ''}</td>
        <td class="mono small">${b.label}</td><td class="num mono" style="color:var(--red)">${money(b.amount)}</td>
        <td><a class="btn sm" href="/customers/${b.customerId}">Recover</a></td></tr>`) : html`<tr><td colspan="7"><div class="empty-state">${raw(iconSvg('receipt'))}<b>No overdue bills.</b><span>No bill is past its due date.</span></div></td></tr>`}</tbody></table>`;

    const steps = [
      ['/issuance', 'truck', 'Morning issuance', 'Issue stock to vans'],
      ['/pos', 'receipt', 'Sales & POS', 'Record counter & spot sales'],
      ['/settlement', 'settlement', 'Van settlement', 'Close van and submit sales'],
      ['/recovery', 'coins', 'Credit recovery', 'Collect customer receivables'],
      ['/reports', 'reports', 'Reports', 'View business reports'],
    ];
    const wf = steps.map(([href, ic, t, s], i) => html`${i ? html`<div class="wf-arrow">${raw(iconSvg('chevronRight'))}</div>` : ''}<a class="wf-step" href="${href}"><div class="wf-ic">${raw(iconSvg(ic))}</div><div><b>${t}</b><span>${s}</span></div></a>`);

    const recentTable = html`<table class="table"><thead>${tableHead(['Date', 'Van', 'Salesman', ['Sales', 'num'], ['Cash', 'num'], ['Closing', 'num'], 'Status', 'Action'])}</thead>
      <tbody>${recent.length ? recent.slice(0, 4).map((s) => html`<tr><td>${niceDate(s.date)}</td><td><b>${s.number}</b></td><td>${s.salesman || '-'}</td>
        <td class="num mono">${money(s.sales_value)}</td><td class="num mono">${money(s.cash_sales)}</td><td class="num mono">${money(s.closing_balance)}</td>
        <td>${s.status === 'posted' ? badge('Posted', 'ok round') : s.status === 'void' ? badge('Void', 'bad round') : badge('Draft', 'warn round')}</td><td><a class="btn sm" href="/settlement/${s.id}">${raw(iconSvg('eye'))} View</a></td></tr>`) : html`<tr><td colspan="8"><div class="empty-state">${raw(iconSvg('truck'))}<b>No records found.</b><span>Van settlements in this range will appear here.</span></div></td></tr>`}</tbody></table>`;

    const stockTable = html`<table class="table"><thead>${tableHead(['Product', ['Stock', 'num'], 'Level'])}</thead>
      <tbody>${lowStock.length ? lowStock.map((p) => {
        const qty = num(p.qty);
        const low = qty < 100;
        const pct = Math.min(100, Math.round((qty / Math.max(500, maxQty)) * 100));
        return html`<tr><td>${p.name}<div class="small muted">${p.sku || ''}</div></td><td class="num mono">${amount(qty)}</td>
          <td><div class="lvl"><div class="lvl-track"><i class="${low ? 'low' : 'ok'}" style="width:${Math.max(4, pct)}%"></i></div>${low ? badge('Low', 'warn round') : badge('OK', 'ok round')}</div></td></tr>`;
      }) : emptyRow(3)}</tbody></table>`;

    const topTable = html`<table class="table"><tbody>${topCustomers.map((cu) => html`<tr><td><a href="/customers/${cu.id}">${cu.name}</a></td>
      <td class="num mono">${money(cu.bal)}</td></tr>`)}</tbody></table>`;

    // Monthly profit (last 12 months)
    const d12 = new Date(today + 'T00:00:00'); d12.setMonth(d12.getMonth() - 11);
    const twelveAgo = `${d12.getFullYear()}-${String(d12.getMonth() + 1).padStart(2, '0')}-01`;
    const spotMonthly = await q(c.env, `SELECT substr(date,1,7) m, COALESCE(SUM(sales_value),0) sales, COALESCE(SUM(cost_value),0) cost FROM settlements WHERE status='posted' AND date >= ? GROUP BY m ORDER BY m`, twelveAgo);
    const counterMonthlySales = await q(c.env, `SELECT substr(s.date,1,7) m, COALESCE(SUM(s.total),0) sales FROM sales s WHERE s.date >= ? GROUP BY m ORDER BY m`, twelveAgo);
    const counterMonthlyCost = await q(c.env, `SELECT substr(s.date,1,7) m, COALESCE(SUM(si.qty*si.cost_rate),0) cost FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.date >= ? GROUP BY m ORDER BY m`, twelveAgo);
    const monthSet = new Set([...spotMonthly.map((r) => r.m), ...counterMonthlySales.map((r) => r.m), ...counterMonthlyCost.map((r) => r.m)]);
    const monthlyRows = [...monthSet].sort().map((m) => {
      const sp = spotMonthly.find((r) => r.m === m) || { sales: 0, cost: 0 };
      const cs = counterMonthlySales.find((r) => r.m === m) || { sales: 0 };
      const cc = counterMonthlyCost.find((r) => r.m === m) || { cost: 0 };
      const sales = num(sp.sales) + num(cs.sales);
      const cost = num(sp.cost) + num(cc.cost);
      const profit = sales - cost;
      return { m, sales, cost, profit };
    });
    const monthlyTable = html`<table class="table"><thead>${tableHead(['Month', ['Sales', 'num'], ['Cost', 'num'], ['Profit', 'num']])}</thead>
      <tbody>${monthlyRows.length ? monthlyRows.map((r) => html`<tr><td><b>${r.m}</b></td><td class="num mono">${money(r.sales)}</td><td class="num mono">${money(r.cost)}</td><td class="num mono" style="color:${r.profit >= 0 ? 'var(--green)' : 'var(--red)'}">${money(r.profit)}</td></tr>`) : emptyRow(4, 'No data.')}</tbody></table>`;

    const actions = `<a class="btn primary" href="/settlement/new">${iconSvg('plus')} New Settlement</a>`;
    const dateFilter = html`<form class="dp-bar no-print" method="get" action="/">
      <div class="dp-field">${raw(iconSvg('calendar'))}<input type="date" name="from" value="${from}" aria-label="From date" /></div>
      <span class="dp-sep">→</span>
      <div class="dp-field">${raw(iconSvg('calendar'))}<input type="date" name="to" value="${to}" aria-label="To date" /></div>
      <button class="btn primary sm" type="submit">Apply</button>
      <div class="dp-quick">
        <a class="dp-chip ${from === today && to === today ? 'on' : ''}" href="/?from=${today}&to=${today}">Today</a>
        <a class="dp-chip ${from === shiftDate(today, -6) && to === today ? 'on' : ''}" href="/?from=${shiftDate(today, -6)}&to=${today}">7 Days</a>
        <a class="dp-chip ${from === firstOfMonth && to === today ? 'on' : ''}" href="/?from=${firstOfMonth}&to=${today}">Month</a>
      </div>
    </form>`;

    // Panel heading helper
    const pHead = (ic, title, sub, extra = '') => html`<div class="panel-heading dir-head"><div class="ph-main"><div class="panel-icon">${raw(iconSvg(ic))}</div><div><h2>${title}</h2>${sub ? html`<p>${sub}</p>` : ''}</div></div>${extra ? raw(extra) : ''}</div>`;

    return c.html(layout({
      user, active: '/', title: 'Distribution Overview',
      subtitle: 'Sales, stock and performance at a glance',
      hero: true, heroIcon: 'reports',
      ok: c.req.query('ok'), err: c.req.query('err'),
      actions,
      children: html`
        ${dateFilter}
        <div class="grid g4" style="margin-bottom:19px">
          ${stat('Sales in Period', money(num(counter?.v) + num(spot?.v)), `Counter ${money(counter?.v)} · Spot ${money(spot?.v)}`, 'red')}
          ${stat('Cash in Hand', money(cash?.v), 'Cash account balance', 'green')}
          ${stat('Market Outstanding', money(ar?.v), 'Customer receivables', 'red')}
          ${stat('Van Stock Value', money(stockVal?.v), 'Loaded with salesmen', '')}
        </div>
        <div class="grid g23">
          <section class="panel">
            ${pHead('reports', 'Sales Overview', `Counter and spot sales combined · ${days.length} day(s)`)}
            <div class="chart">
              <div class="chart-scale">${scaleLabels.map((l) => html`<span>${l}</span>`)}</div>
              <div class="chart-main">
                <div class="chart-grid">${[0, 1, 2, 3, 4].map(() => html`<i></i>`)}</div>
                <div class="chart-bars">${bars}</div>
              </div>
            </div>
          </section>
          <section class="panel">
            ${pHead('truck', 'Van Operations', 'Today\'s van load and settlement status', `<a class="btn outline-red" href="/issuance">${iconSvg('issuance')} Morning Issuance ${iconSvg('arrowRight')}</a>`)}
            <div class="vanops">
              <div class="donut" style="background:conic-gradient(#16a34a 0 ${issuedPct}%, #e5e7eb ${issuedPct}% 100%)"><div class="donut-in"><b>${vanCount}</b><span>Vans</span></div></div>
              <div class="vlegend">
                <div class="vrow"><span class="dot green"></span>Issued <b>${issuedCount}</b></div>
                <div class="vrow"><span class="dot gray"></span>Not issued <b>${notIssued}</b></div>
                <div class="vrow"><span class="dot red"></span>Pending settlements <b>${pending}</b></div>
              </div>
            </div>
            <div class="vnote"><span><span class="sq green"></span>Issued (${issuedCount})</span><span><span class="sq gray"></span>Not issued (${notIssued})</span></div>
          </section>
        </div>
        <div class="grid g23" style="margin-top:19px">
          <div class="stack">
            <section class="panel purchase-panel">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
                ${pHead('recovery', 'Overdue Bills', overdue.count ? `Due date passed, not received · ${overdue.count} bill(s) · ${money(overdue.total)} pending` : 'Due date passed, not received · No bill is past its due date')}
                <a class="btn sm" href="/recovery">View All &rarr;</a>
              </div>
              <div class="table-wrap">${overdueTable}</div>
            </section>
            <section class="panel purchase-panel">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
                ${pHead('truck', 'Recent Van Settlements', `${recent.length} in range`)}
                <a class="btn sm" href="/settlement">View All &rarr;</a>
              </div>
              <div class="table-wrap">${recentTable}</div>
            </section>
            <section class="panel">
              ${pHead('issuance', 'Operational Workflow', 'Daily flow from van load to reports')}
              <div class="wf">${wf}</div>
            </section>
            <section class="panel purchase-panel">
              ${pHead('reports', 'Monthly Profit', 'Sales minus cost · last 12 months')}
              <div class="table-wrap">${monthlyTable}</div>
            </section>
          </div>
          <div class="stack">
            <section class="panel purchase-panel">
              ${pHead('box', 'Warehouse Stock', 'Lowest stock items first')}
              <div class="table-wrap">${stockTable}</div>
              <div class="catfoot" style="display:flex;justify-content:flex-end"><a class="primary recv-btn" href="/inventory">View Full Stock ${raw(iconSvg('arrowRight'))}</a></div>
            </section>
            <section class="panel purchase-panel">
              ${pHead('coins', 'Top Outstanding Parties', 'Highest customer balances')}
              <div class="table-wrap">${topTable}</div>
            </section>
          </div>
        </div>`,
    }));
  });

  // ---------- API: dashboard ----------
  app.get('/api/dashboard', async (c) => {
    const user = c.get('user');
    const today = todayPK();
    let from = String(c.req.query('from') || '').trim();
    let to = String(c.req.query('to') || '').trim();
    const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
    if (!isDate(from)) from = shiftDate(today, -6);
    if (!isDate(to)) to = today;
    if (from > to) { const t = from; from = to; to = t; }

    const counter = await one(c.env, 'SELECT COALESCE(SUM(total),0) v, COUNT(*) n FROM sales WHERE date BETWEEN ? AND ?', from, to);
    const spot = await one(c.env, `SELECT COALESCE(SUM(sales_value),0) v, COALESCE(SUM(credit_sales),0) cr, COUNT(*) n FROM settlements WHERE date BETWEEN ? AND ? AND status='posted'`, from, to);
    const cash = await one(c.env, `SELECT COALESCE(SUM(debit-credit),0) v FROM journal_lines WHERE account_code='1000'`);
    const ar = await one(c.env, `SELECT COALESCE(SUM(debit-credit),0) v FROM journal_lines WHERE account_code='1100'`);
    const stockVal = await one(c.env, `SELECT COALESCE(SUM(s.qty*p.purchase_rate),0) v FROM stock s JOIN products p ON p.id=s.product_id WHERE s.loc_type='van'`);
    const drafts = await one(c.env, `SELECT COUNT(*) n FROM settlements WHERE status='draft'`);
    const unissued = await one(c.env, `SELECT COUNT(*) n FROM vans WHERE active=1 AND id NOT IN (SELECT van_id FROM issuances WHERE date = ?)`, to);
    const totalVans = await one(c.env, 'SELECT COUNT(*) n FROM vans WHERE active=1');

    const allDays = [];
    let cur = from;
    while (cur <= to) { allDays.push(cur); cur = shiftDate(cur, 1); }
    const days = allDays.length > 31 ? allDays.slice(-31) : allDays;
    const series = await q(c.env, `SELECT d.date,
        COALESCE((SELECT SUM(total) FROM sales WHERE date=d.date),0) +
        COALESCE((SELECT SUM(sales_value) FROM settlements WHERE date=d.date AND status='posted'),0) AS total
      FROM (SELECT date FROM sales WHERE date BETWEEN ? AND ? UNION SELECT date FROM settlements WHERE date BETWEEN ? AND ?) d
      ORDER BY d.date`, from, to, from, to);
    const dayMap = new Map(series.map((s) => [s.date, num(s.total)]));
    const dayTotals = days.map((d) => ({ date: d, total: dayMap.get(d) || 0 }));

    const toVans = await q(c.env, `SELECT i.van_id, i.total_value, v.number, sm.name AS salesman,
        st.id AS settlement_id, st.status FROM issuances i LEFT JOIN vans v ON v.id=i.van_id
        LEFT JOIN salesmen sm ON sm.id=i.salesman_id LEFT JOIN settlements st ON st.issuance_id=i.id
      WHERE i.date=? ORDER BY v.number`, to);
    const recent = await q(c.env, `SELECT st.*, v.number, sm.name AS salesman FROM settlements st
      LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id
      WHERE st.date BETWEEN ? AND ? ORDER BY st.id DESC LIMIT 8`, from, to);
    const lowStock = await q(c.env, `SELECT p.name, p.sku, COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) qty
      FROM products p WHERE p.active=1 ORDER BY qty ASC LIMIT 6`);
    const topCustomers = await q(c.env, `SELECT cu.id, cu.name, COALESCE((SELECT SUM(debit-credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) bal
      FROM customers cu ORDER BY bal DESC LIMIT 6`);

    const d12 = new Date(today + 'T00:00:00'); d12.setMonth(d12.getMonth() - 11);
    const twelveAgo = `${d12.getFullYear()}-${String(d12.getMonth() + 1).padStart(2, '0')}-01`;
    const spotMonthly = await q(c.env, `SELECT substr(date,1,7) m, COALESCE(SUM(sales_value),0) sales, COALESCE(SUM(cost_value),0) cost FROM settlements WHERE status='posted' AND date >= ? GROUP BY m ORDER BY m`, twelveAgo);
    const counterMonthlySales = await q(c.env, `SELECT substr(s.date,1,7) m, COALESCE(SUM(s.total),0) sales FROM sales s WHERE s.date >= ? GROUP BY m ORDER BY m`, twelveAgo);
    const counterMonthlyCost = await q(c.env, `SELECT substr(s.date,1,7) m, COALESCE(SUM(si.qty*si.cost_rate),0) cost FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE s.date >= ? GROUP BY m ORDER BY m`, twelveAgo);
    const monthSet = new Set([...spotMonthly.map((r) => r.m), ...counterMonthlySales.map((r) => r.m), ...counterMonthlyCost.map((r) => r.m)]);
    const monthlyRows = [...monthSet].sort().map((m) => {
      const sp = spotMonthly.find((r) => r.m === m) || { sales: 0, cost: 0 };
      const cs = counterMonthlySales.find((r) => r.m === m) || { sales: 0 };
      const cc = counterMonthlyCost.find((r) => r.m === m) || { cost: 0 };
      const sales = num(sp.sales) + num(cs.sales);
      const cost = num(sp.cost) + num(cc.cost);
      return { m, sales, cost, profit: sales - cost };
    });

    return c.json({ from, to, counter, spot, cash, ar, stockVal, drafts: num(drafts?.n), unissued: num(unissued?.n), totalVans: num(totalVans?.n), dayTotals, toVans, recent, lowStock, topCustomers, monthlyRows, overdue: await overdueBills(c.env) });
  });

  // ---------- API: search ----------
  app.get('/api/search', async (c) => {
    const user = c.get('user');
    const term = String(c.req.query('q') || '').trim();
    const like = `%${term}%`;
    const products = term ? await q(c.env, `SELECT id, name, sku FROM products WHERE name LIKE ? OR sku LIKE ? ORDER BY name LIMIT 8`, like, like) : [];
    const customers = term ? await q(c.env, `SELECT id, name, code, shop_name FROM customers WHERE name LIKE ? OR code LIKE ? OR shop_name LIKE ? OR phone LIKE ? ORDER BY name LIMIT 8`, like, like, like, like) : [];
    const vans = term ? await q(c.env, `SELECT id, number, model FROM vans WHERE number LIKE ? OR model LIKE ? ORDER BY number LIMIT 8`, like, like) : [];
    const salesmen = term ? await q(c.env, `SELECT id, name FROM salesmen WHERE name LIKE ? ORDER BY name LIMIT 8`, like) : [];
    return c.json({ term, products, customers, vans, salesmen });
  });

  // ---------- API: alerts ----------
  app.get('/api/alerts', async (c) => {
    const user = c.get('user');
    const today = todayPK();
    const drafts = await q(c.env, `SELECT st.id, st.date, st.closing_balance, v.number, sm.name AS salesman FROM settlements st
      LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id WHERE st.status='draft' ORDER BY st.date DESC LIMIT 10`);
    const unissued = await q(c.env, `SELECT v.id, v.number, v.model FROM vans v WHERE v.active=1
      AND v.id NOT IN (SELECT van_id FROM issuances WHERE date=?) ORDER BY v.number`, today);
    const lowStock = (await q(c.env, `SELECT p.id, p.name, p.sku, COALESCE((SELECT qty FROM stock WHERE product_id=p.id AND loc_type='warehouse' AND loc_id=1),0) qty
      FROM products p WHERE p.active=1 ORDER BY qty ASC LIMIT 10`)).filter((x) => num(x.qty) < 100);
    const overLimit = (await q(c.env, `SELECT cu.id, cu.name, cu.code, cu.credit_limit,
        COALESCE((SELECT SUM(jl.debit-jl.credit) FROM journal_lines jl WHERE jl.account_code='1100' AND jl.party_type='customer' AND jl.party_id=cu.id),0) AS bal
      FROM customers cu WHERE cu.active=1 AND cu.credit_limit > 0 ORDER BY bal DESC`)).filter((x) => num(x.bal) > num(x.credit_limit));
    return c.json({ drafts, unissued, lowStock, overLimit });
  });
}
