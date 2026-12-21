import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { randomId, verifyPassword } from './crypto.js';
import { one, run } from './db.js';

export const SESSION_COOKIE = 'cnext_session';
const SESSION_HOURS = 12;

export async function loadUser(c) {
  const sid = getCookie(c, SESSION_COOKIE);
  if (!sid) return null;
  const row = await one(
    c.env,
    `SELECT u.id, u.name, u.username, u.role FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > ? AND u.active = 1`,
    sid, new Date().toISOString()
  );
  return row || null;
}

export async function signIn(c, username, password) {
  const user = await one(c.env, 'SELECT * FROM users WHERE username = ? AND active = 1', String(username || '').trim().toLowerCase());
  if (!user) return null;
  const ok = await verifyPassword(String(password || ''), user.password_hash);
  if (!ok) return null;

  const sid = randomId(32);
  const expires = new Date(Date.now() + SESSION_HOURS * 3600 * 1000).toISOString();
  await run(c.env, 'INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?,?,?,?)',
    sid, user.id, expires, new Date().toISOString());

  const secure = new URL(c.req.url).protocol === 'https:';
  setCookie(c, SESSION_COOKIE, sid, {
    httpOnly: true, sameSite: 'Lax', path: '/', secure, maxAge: SESSION_HOURS * 3600,
  });
  return { id: user.id, name: user.name, username: user.username, role: user.role };
}

export async function signOut(c) {
  const sid = getCookie(c, SESSION_COOKIE);
  if (sid) await run(c.env, 'DELETE FROM sessions WHERE id = ?', sid);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}
