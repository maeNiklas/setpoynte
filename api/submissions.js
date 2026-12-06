import { db } from '../lib/db.js';
import { requireAdmin } from '../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!requireAdmin(req, res)) return;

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
