import { Hono } from 'hono';
import { ensureSchema, q } from './db.js';
import { loadUser } from './auth.js';
import { CSS, canSee } from './ui.js';
import { coreRoutes } from './pages/core.js';
import { masterRoutes } from './pages/masters.js';
import { operationRoutes } from './pages/operations.js';
import { settlementRoutes } from './pages/settlement.js';
import { financeRoutes } from './pages/finance.js';
import { reportRoutes } from './pages/reports.js';
import { adminRoutes } from './pages/admin.js';

const app = new Hono();
let ready = false;

app.use('*', async (c, next) => {
  if (!ready) {
    await ensureSchema(c.env);
    ready = true;
  }
  await next();
});

app.get('/styles.css', (c) => c.body(CSS, 200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'public, max-age=3600' }));
app.get('/favicon.ico', (c) => c.body('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#8e1f38"/><text x="16" y="21" text-anchor="middle" font-size="14" font-weight="bold" fill="#fff" font-family="sans-serif">BT</text></svg>', 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' }));

app.use('*', async (c, next) => {
  const url = new URL(c.req.url);
  const path = url.pathname;

  if (path === '/login') {
    const user = await loadUser(c);
    if (user) return c.redirect('/');
    return next();
  }
  if (path === '/styles.css' || path === '/favicon.ico') return next();
  if (path === '/api/login' || path === '/api/logout') return next();
  if (path.startsWith('/api/')) {
    const user = await loadUser(c);
    if (!user) return c.json({ user: null }, 401);
    c.set('user', user);
    return next();
  }

  const user = await loadUser(c);
  if (!user) return c.redirect('/login');
  const companies = await q(c.env, 'SELECT * FROM companies WHERE active = 1 ORDER BY id');
  const cookieStr = c.req.header('cookie') || '';
  const mCo = cookieStr.match(/(?:^|;\s*)bt_company=(\d+)/);
  const reqCo = mCo ? Number(mCo[1]) : 0;
  const activeCo = companies.find((co) => co.id === reqCo) || companies[0] || { id: 1, name: 'Cola Next', code: 'CN' };
  user._companyId = activeCo.id;
  user._companies = companies;
  c.set('companyId', activeCo.id);
  c.set('companies', companies);
  c.set('user', user);

  if (path === '/company/switch' && c.req.method === 'POST') {
    const b = await c.req.parseBody();
    const cid = Number(b.company_id) || 1;
    const valid = companies.find((co) => co.id === cid) ? cid : activeCo.id;
    c.header('Set-Cookie', `bt_company=${valid}; Path=/; Max-Age=2592000; SameSite=Lax`);
    const ref = c.req.header('referer');
    let dest = '/';
    if (ref) { try { dest = new URL(ref).pathname + new URL(ref).search; } catch {} }
    return c.redirect(dest);
  }

  if (c.req.method === 'POST') {
    const origin = c.req.header('origin');
    if (origin) {
      try {
        const originHost = new URL(origin).host;
        const allowed = [url.host, c.req.header('x-forwarded-host')].filter(Boolean);
        if (!allowed.includes(originHost)) return c.text('Cross-site request blocked.', 403);
      } catch {
        return c.text('Bad origin.', 403);
      }
    }
    const ctype = c.req.header('content-type') || '';
    if (!ctype.includes('application/x-www-form-urlencoded') && !ctype.includes('multipart/form-data')) {
      return c.text('Unsupported content type.', 415);
    }
  }

  const base = path === '/' ? '/' : '/' + path.slice(1).split('/')[0];
  if (!canSee(user.role, base)) {
    return c.html(`<div style="font-family:system-ui;padding:40px;max-width:520px;margin:0 auto">
      <h1 style="font-size:20px">403 · Access denied</h1>
      <p style="color:#475569">Your role (${user.role}) cannot open this page.</p>
      <p><a href="/" style="color:#a52c43">Back to dashboard</a></p></div>`, 403);
  }
  await next();
});

app.get('/api/me', (c) => {
  const user = c.get('user');
  return c.json({ user: user ? { id: user.id, username: user.username, name: user.name, role: user.role } : null });
});

coreRoutes(app);
masterRoutes(app);
operationRoutes(app);
settlementRoutes(app);
financeRoutes(app);
reportRoutes(app);
adminRoutes(app);

app.notFound((c) => c.html(`<div style="font-family:system-ui;padding:40px;max-width:520px;margin:0 auto">
  <h1 style="font-size:20px">404 · Page not found</h1>
  <p style="color:#475569">The page does not exist or was moved.</p>
  <p><a href="/" style="color:#a52c43">Back to dashboard</a></p></div>`, 404));

app.onError((err, c) => {
  console.error('Unhandled error:', err);
  const user = c.get('user');
  return c.html(`<div style="font-family:system-ui;padding:40px;max-width:640px;margin:0 auto">
    <h1 style="font-size:20px">Something went wrong</h1>
    <p style="color:#475569">The action could not be completed. No changes were saved for this request.</p>
    <pre style="background:#f1f5f9;padding:12px;border-radius:8px;font-size:12px;white-space:pre-wrap">${!user ? 'Sign in to continue.' : String(err.message || err)}</pre>
    <p><a href="${user ? '/' : '/login'}" style="color:#a52c43">${user ? 'Back to dashboard' : 'Go to sign in'}</a></p></div>`, 500);
});

export default app;
