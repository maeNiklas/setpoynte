import { db } from '../lib/db.js';
import { sendMail } from '../lib/mail.js';
import { clean } from '../lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const body = typeof req.body === 'object' && req.body ? req.body : {};

  // Honeypot: real visitors never fill this field.
  if (clean(body.website, 200)) return res.status(200).json({ ok: true });

  const entry = {
    name: clean(body.name, 200),
    company: clean(body.company, 200),
    email: clean(body.email, 320),
    phone: clean(body.phone, 50),
    message: clean(body.message, 5000),
  };
  if (!entry.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email)) {
    return res.status(400).json({ error: 'Fyll i namn och en giltig e-postadress.' });
  }

  try {
    const sql = await db();
    const [row] = await sql`
      insert into setpoynte.contact_submissions (name, company, email, phone, message)
      values (${entry.name}, ${entry.company || null}, ${entry.email}, ${entry.phone || null}, ${entry.message || null})
      returning id`;
    let sent = false;
    try {
      sent = await sendMail({
        subject: `Kontaktförfrågan: ${entry.name}${entry.company ? ` (${entry.company})` : ''}`,
        heading: 'Ny kontaktförfrågan via setpoynte.com',
        rows: [['Namn', entry.name], ['Företag', entry.company], ['E-post', entry.email], ['Telefon', entry.phone], ['Meddelande', entry.message]],
        replyTo: entry.email,
      });
    } catch (e) { console.error('Mail failed', e); }
    if (sent) await sql`update setpoynte.contact_submissions set email_sent = true where id = ${row.id}`;
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Contact submit failed', err);
    return res.status(500).json({ error: 'Något gick fel. Försök igen eller mejla oss direkt.' });
  }
}
