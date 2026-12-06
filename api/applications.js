import { db } from '../lib/db.js';
import { requireAdmin } from '../lib/auth.js';

// Admin only.
// GET            → list applications (without the CV bytes)
// GET ?cv=…      → download the CV of one application
// DELETE ?id=…   → delete an application, CV included

export default async function handler(req, res) {
  if (!requireAdmin(req, res)) return;
  try {
    const sql = await db();

    if (req.method === 'GET' && req.query.cv) {
      const [row] = await sql`
        select cv_name, cv_type, cv_data from setpoynte.applications
        where id = ${Number(req.query.cv) || 0} and cv_data is not null`;
      if (!row) return res.status(404).json({ error: 'Inget CV hittades.' });
      res.setHeader('Content-Type', row.cv_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(row.cv_name || 'cv')}`);
      return res.status(200).send(Buffer.from(row.cv_data));
    }

    if (req.method === 'GET') {
      const applications = await sql`
        select a.id, a.created_at, a.job_id, j.title as job_title, a.name, a.email, a.phone, a.linkedin,
               a.location, a.role, a.experience, a.availability, a.available_from, a.skills, a.tools,
               a.message, a.cv_name, a.cv_size, a.email_sent
        from setpoynte.applications a left join setpoynte.jobs j on j.id = a.job_id
        order by a.created_at desc limit 1000`;
      return res.status(200).json({ applications });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query.id);
      if (!id) return res.status(400).json({ error: 'id saknas' });
      await sql`delete from setpoynte.applications where id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Applications failed', err);
    return res.status(500).json({ error: 'Något gick fel med databasen.' });
  }
}
