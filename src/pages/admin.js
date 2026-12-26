import { html } from 'hono/html';
import { q, one, run, r2, logAction, todayPK } from '../db.js';
import { num, money, niceDate, backWith } from '../lib.js';
import { hashPassword } from '../crypto.js';
import { layout, card, stat, field, selectField, badge, tableHead, emptyRow, statusBadge } from '../ui.js';

const ROLES = [['admin', 'Admin (full access)'], ['manager', 'Manager (operations)'], ['accountant', 'Accountant (finance)'], ['salesman', 'Salesman (view own work)']];
const TABS = [['users', 'Users & Roles'], ['approvals', 'Settlement Approvals'], ['logs', 'Activity Logs'], ['backup', 'Backup & Security']];

export function adminRoutes(app) {
  app.use('/admin/*', async (c, next) => {
    if (c.get('user')?.role !== 'admin') return c.text('Admin access only.', 403);
    await next();
  });

  app.get('/admin', async (c) => {
    const user = c.get('user');
    const tab = c.req.query('tab') || 'users';
    const users = await q(c.env, 'SELECT * FROM users ORDER BY id');
    const drafts = await q(c.env, `SELECT st.*, v.number, sm.name AS salesman FROM settlements st
      LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id
      WHERE st.status='draft' ORDER BY st.date DESC`);
    const logs = await q(c.env, 'SELECT * FROM logs ORDER BY id DESC LIMIT 100');
    const counts = {
      sales: (await one(c.env, 'SELECT COUNT(*) n FROM sales'))?.n || 0,
      settlements: (await one(c.env, 'SELECT COUNT(*) n FROM settlements'))?.n || 0,
      customers: (await one(c.env, 'SELECT COUNT(*) n FROM customers'))?.n || 0,
      logs: (await one(c.env, 'SELECT COUNT(*) n FROM logs'))?.n || 0,
    };

    const userRows = users.map((u) => html`<tr>
      <td><b>${u.name}</b></td><td class="mono">${u.username}</td>
      <td>${badge(u.role, u.role === 'admin' ? 'bad' : u.role === 'manager' ? 'info' : u.role === 'accountant' ? 'warn' : 'mute')}</td>
      <td>${u.active ? badge('Active', 'ok') : badge('Disabled', 'mute')}</td>
      <td class="small muted">${new Date(u.created_at).toLocaleDateString('en-GB')}</td>
      <td class="no-print">${u.username === 'admin' ? html`<span class="small muted">Protected</span>` : html`
        <form method="post" action="/admin/users/${u.id}/toggle" style="display:inline"><button class="btn sm" type="submit">${u.active ? 'Disable' : 'Enable'}</button></form>
        <form method="post" action="/admin/users/${u.id}/password" class="rowline" style="display:inline-flex;gap:4px">
          <input type="password" name="password" autocomplete="new-password" aria-label="New password for ${u.username}" placeholder="New password" minlength="6" required style="border:1px solid #cbd5e1;border-radius:6px;padding:4px 7px;font-size:11.5px;width:120px" />
          <button class="btn sm" type="submit">Reset</button></form>`}</td></tr>`);

    const logRows = logs.map((l) => html`<tr><td class="small muted">${new Date(l.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Karachi' })}</td>
      <td>${l.username}</td><td><span class="pill">${l.action}</span></td><td class="small">${l.detail}</td></tr>`);

    const draftRows = drafts.map((s) => html`<tr><td>${niceDate(s.date)}</td><td>${s.number}</td><td>${s.salesman}</td>
      <td class="num mono">${money(s.sales_value)}</td><td class="num mono">${money(s.cash_received)}</td>
      <td class="num mono">${money(s.closing_balance)}</td><td>${statusBadge(s.status)}</td>
      <td><a class="btn sm" href="/settlement/${s.id}">Review</a>
        <form method="post" action="/settlement/${s.id}/post" style="display:inline"><button class="btn sm primary" type="submit">Approve & Post</button></form></td></tr>`);

    const tabLink = (k, l) => html`<a href="/admin?tab=${k}" class="${tab === k ? 'on' : ''}">${l}</a>`;

    const bodies = {
      users: html`<div class="grid g23">
        ${card('System Users', html`<table class="table"><thead>${tableHead(['Name', 'Username', 'Role', 'Status', 'Created', ''])}</thead><tbody>${userRows}</tbody></table>`, { tight: true })}
        ${card('Create User', html`<form method="post" action="/admin/users">
          <div class="grid">${field('Full Name', 'name', { required: true })}${field('Username', 'username', { required: true, hint: 'Lowercase, no spaces' })}
          ${field('Password', 'password', { type: 'password', required: true, hint: 'At least 6 characters' })}
          ${selectField('Role', 'role', ROLES, { selected: 'salesman' })}</div>
          <div class="formfoot"><button class="btn primary" type="submit">Create User</button></div></form>`, { hint: 'Role controls every menu and action' })}
      </div>`,
      approvals: card('Settlement Approval & Posting', html`<table class="table"><thead>${tableHead(['Date', 'Van', 'Salesman', ['Sales', 'num'], ['Cash Recv.', 'num'], ['Closing', 'num'], 'Status', ''])}</thead>
        <tbody>${draftRows.length ? draftRows : emptyRow(8, 'No drafts waiting for approval.')}</tbody></table>`, { tight: true, hint: 'Only a posted settlement touches the ledgers' }),
      logs: card('Complete Activity Log', html`<table class="table"><thead>${tableHead(['Time', 'User', 'Action', 'Detail'])}</thead><tbody>${logRows.length ? logRows : emptyRow(4)}</tbody></table>`, { tight: true }),
      backup: html`<div class="grid g2">
        ${card('Data Backup', html`<p class="small muted">Download a full JSON backup of products, customers, vans, sales, settlements, payments and ledgers. Keep this file safe.</p>
          <div class="rowline"><a class="btn primary" href="/admin/backup.json">Download Backup (JSON)</a>
          <a class="btn dark" href="/reports/export?type=customer">Export Outstanding (CSV)</a></div>
          <div class="kv" style="grid-template-columns:1fr;margin-top:14px">
            <div><span>Counter invoices</span><b>${counts.sales}</b></div>
            <div><span>Van settlements</span><b>${counts.settlements}</b></div>
            <div><span>Customers</span><b>${counts.customers}</b></div>
            <div><span>Activity log rows</span><b>${counts.logs}</b></div>
          </div>`, { hint: 'Database: Cloudflare D1' })}
        ${card('Security Rules', html`<ul class="small muted" style="margin:0;padding-left:18px;line-height:2">
          <li>Passwords are hashed with PBKDF2-SHA256 and a random salt.</li>
          <li>Session cookies are HttpOnly and expire after 12 hours.</li>
          <li>Every write checks the user role on the server.</li>
          <li>Cross-site POST requests are rejected.</li>
          <li>One settlement per van per day prevents duplicates.</li>
          <li>Posted settlements cannot be edited or deleted.</li>
          <li>Every action is written to the activity log.</li></ul>`)}
      </div>`,
    };

    return c.html(layout({
      user, active: '/admin', title: 'Admin & User Management',
      subtitle: 'Users, roles, approvals, activity logs and backups',
      ok: c.req.query('ok'), err: c.req.query('err'),
      children: html`<div class="grid g4" style="margin-bottom:16px">
          ${stat('Users', String(users.length), `${users.filter((u) => u.active).length} active`, '')}
          ${stat('Pending Approvals', String(drafts.length), 'Draft settlements', drafts.length ? 'red' : 'green')}
          ${stat('Counter Invoices', String(counts.sales), 'All time', 'blue')}
          ${stat('Activity Records', String(counts.logs), 'Audit trail', '')}
        </div>
        <div class="tabs">${TABS.map(([k, l]) => tabLink(k, l))}</div>
        ${bodies[tab] || bodies.users}`,
    }));
  });

  app.post('/admin/users', async (c) => {
    const b = await c.req.parseBody();
    const username = String(b.username || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!b.name || !username || password.length < 6) return backWith(c, '/admin', 'err', 'Name, username and a password of 6+ characters are required.');
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) return backWith(c, '/admin', 'err', 'Username must be 3-30 characters: letters, numbers, dot, dash or underscore.');
    const exists = await one(c.env, 'SELECT id FROM users WHERE username = ?', username);
    if (exists) return backWith(c, '/admin', 'err', 'This username already exists.');
    await run(c.env, 'INSERT INTO users (name, username, password_hash, role, active, created_at) VALUES (?,?,?,?,1,?)',
      String(b.name), username, await hashPassword(password), String(b.role || 'salesman'), new Date().toISOString());
    await logAction(c.env, c.get('user').id, c.get('user').username, 'user.create', `${username} as ${b.role}`);
    return backWith(c, '/admin', 'ok', 'User created.');
  });

  app.post('/admin/users/:id/toggle', async (c) => {
    const id = num(c.req.param('id'));
    const target = await one(c.env, 'SELECT * FROM users WHERE id = ?', id);
    if (!target) return backWith(c, '/admin', 'err', 'User not found.');
    if (target.username === 'admin') return backWith(c, '/admin', 'err', 'The main admin account cannot be disabled.');
    await run(c.env, 'UPDATE users SET active = 1 - active WHERE id = ?', id);
    await logAction(c.env, c.get('user').id, c.get('user').username, 'user.toggle', `${target.username} now ${target.active ? 'disabled' : 'active'}`);
    return backWith(c, '/admin', 'ok', 'User status changed.');
  });

  app.post('/admin/users/:id/password', async (c) => {
    const id = num(c.req.param('id'));
    const b = await c.req.parseBody();
    const password = String(b.password || '');
    if (password.length < 6) return backWith(c, '/admin', 'err', 'Password must be at least 6 characters.');
    const target = await one(c.env, 'SELECT * FROM users WHERE id = ?', id);
    if (!target) return backWith(c, '/admin', 'err', 'User not found.');
    await run(c.env, 'UPDATE users SET password_hash = ? WHERE id = ?', await hashPassword(password), id);
    await run(c.env, 'DELETE FROM sessions WHERE user_id = ?', id);
    await logAction(c.env, c.get('user').id, c.get('user').username, 'user.password', `Password reset for ${target.username}`);
    return backWith(c, '/admin', 'ok', `Password changed for ${target.username}.`);
  });

  app.get('/admin/backup.json', async (c) => {
    if (c.get('user')?.role !== 'admin') return c.text('Admin access only.', 403);
    const tables = ['products', 'customers', 'suppliers', 'routes', 'warehouses', 'vans', 'salesmen', 'assignments',
      'stock', 'issuances', 'issuance_items', 'sales', 'sale_items', 'settlements', 'settlement_items',
      'settlement_credits', 'settlement_recoveries', 'payments', 'expenses', 'journal', 'journal_lines', 'accounts'];
    const data = { generated_at: new Date().toISOString(), company: 'Bilal Trader Distribution', tables: {} };
    for (const t of tables) {
      try { data.tables[t] = await q(c.env, `SELECT * FROM ${t} LIMIT 20000`); } catch { data.tables[t] = []; }
    }
    await logAction(c.env, c.get('user').id, c.get('user').username, 'data.backup', 'Full JSON backup downloaded');
    return c.body(JSON.stringify(data, null, 2), 200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="bilal-trader-backup-${todayPK()}.json"`,
    });
  });

  // ---------- API: admin ----------
  app.get('/api/admin', async (c) => {
    const user = c.get('user');
    const users = await q(c.env, 'SELECT * FROM users ORDER BY id');
    const drafts = await q(c.env, `SELECT st.*, v.number, sm.name AS salesman FROM settlements st
      LEFT JOIN vans v ON v.id=st.van_id LEFT JOIN salesmen sm ON sm.id=st.salesman_id
      WHERE st.status='draft' ORDER BY st.date DESC`);
    const logs = await q(c.env, 'SELECT * FROM logs ORDER BY id DESC LIMIT 100');
    const counts = {
      sales: (await one(c.env, 'SELECT COUNT(*) n FROM sales'))?.n || 0,
      settlements: (await one(c.env, 'SELECT COUNT(*) n FROM settlements'))?.n || 0,
      customers: (await one(c.env, 'SELECT COUNT(*) n FROM customers'))?.n || 0,
      logs: (await one(c.env, 'SELECT COUNT(*) n FROM logs'))?.n || 0,
    };
    return c.json({ users, drafts, logs, counts });
  });
}
