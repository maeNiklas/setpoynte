import { timingSafeEqual } from 'node:crypto';

// Admin endpoints use a single shared password (ADMIN_PASSWORD in Vercel), sent as a Bearer token.
export function authorized(req) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return null;
  const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Sends 503/401 and returns false unless the request carries the admin password. */
export function requireAdmin(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  const ok = authorized(req);
  if (ok === null) { res.status(503).json({ error: 'ADMIN_PASSWORD är inte satt i Vercel.' }); return false; }
  if (!ok) { res.status(401).json({ error: 'Fel lösenord.' }); return false; }
  return true;
}

export const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
