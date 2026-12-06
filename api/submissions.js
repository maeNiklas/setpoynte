import { timingSafeEqual } from 'node:crypto';
import { db } from '../lib/db.js';

function authorized(req) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return null;
  const given = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const ok = authorized(req);
  if (ok === null) return res.status(503).json({ error: 'ADMIN_PASSWORD är inte satt i Vercel.' });
  if (!ok) return res.status(401).json({ error: 'Fel lösenord.' });

  try {
    const sql = await db();
    const rows = await sql`
      select id, created_at, name, company, email, phone, message, email_sent
      from setpoynte.contact_submissions
      order by created_at desc
      limit 1000`;
    return res.status(200).json({ submissions: rows });
  } catch (err) {
    console.error('List submissions failed', err);
    return res.status(500).json({ error: 'Kunde inte läsa från databasen.' });
  }
}
