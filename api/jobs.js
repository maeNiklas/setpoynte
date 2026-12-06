import { db } from '../lib/db.js';
import { requireAdmin, clean } from '../lib/auth.js';

// GET              → published assignments (public)
// GET ?all=1       → every assignment (admin)
// POST             → create (admin)
// PUT ?id=…        → update (admin)
// DELETE ?id=…     → delete (admin)

const PUBLIC_COLS = ['id', 'created_at', 'title', 'client', 'scope', 'location', 'start_date', 'duration', 'description', 'skills'];

function parseJob(body) {
  const skills = Array.isArray(body.skills) ? body.skills : String(body.skills || '').split(',');
  return {
    title: clean(body.title, 200),
    client: clean(body.client, 300) || null,
    scope: clean(body.scope, 100) || null,
    location: clean(body.location, 100) || null,
    start_date: clean(body.start_date, 100) || null,
    duration: clean(body.duration, 100) || null,
    description: clean(body.description, 8000) || null,
    skills: skills.map((s) => clean(s, 60)).filter(Boolean).slice(0, 20),
    published: body.published === true,
  };
}

export default async function handler(req, res) {
  const id = Number(req.query.id) || null;
  try {
    if (req.method === 'GET' && !req.query.all) {
      const sql = await db();
      const jobs = await sql`
        select ${sql(PUBLIC_COLS)} from setpoynte.jobs
        where published order by created_at desc limit 100`;
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
      return res.status(200).json({ jobs });
    }

    if (!requireAdmin(req, res)) return;
    const sql = await db();

    if (req.method === 'GET') {
      const jobs = await sql`
        select j.*, (select count(*)::int from setpoynte.applications a where a.job_id = j.id) as applications
        from setpoynte.jobs j order by j.created_at desc`;
      return res.status(200).json({ jobs });
    }

    if (req.method === 'POST' || req.method === 'PUT') {
      const job = parseJob(typeof req.body === 'object' && req.body ? req.body : {});
      if (!job.title) return res.status(400).json({ error: 'Uppdraget behöver en rubrik.' });
      if (req.method === 'POST') {
        const [row] = await sql`insert into setpoynte.jobs ${sql(job)} returning *`;
        return res.status(201).json({ job: row });
      }
      if (!id) return res.status(400).json({ error: 'id saknas' });
      const [row] = await sql`update setpoynte.jobs set ${sql(job)}, updated_at = now() where id = ${id} returning *`;
      return row ? res.status(200).json({ job: row }) : res.status(404).json({ error: 'Hittades inte' });
    }

    if (req.method === 'DELETE') {
      if (!id) return res.status(400).json({ error: 'id saknas' });
      await sql`delete from setpoynte.jobs where id = ${id}`;
      return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Jobs failed', err);
    if (!res.headersSent) return res.status(500).json({ error: 'Något gick fel med databasen.' });
  }
}
