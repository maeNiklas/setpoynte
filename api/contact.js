import { db } from '../lib/db.js';

const TO = process.env.CONTACT_TO || 'niklas@setpoynte.com';
const FROM = process.env.CONTACT_FROM || 'Setpoynte <onboarding@resend.dev>';

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function sendMail(entry) {
  // Nyckeln ligger i Vercel som RESEND_API_KEY (eller 'sending', namnet den fick i dashboarden).
  const key = process.env.RESEND_API_KEY || process.env.sending;
  if (!key) return false;
  const rows = [
    ['Namn', entry.name], ['Företag', entry.company], ['E-post', entry.email],
    ['Telefon', entry.phone], ['Meddelande', entry.message],
  ].filter(([, v]) => v);
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  const html = `<h2 style="font-family:sans-serif">Ny kontaktförfrågan via setpoynte.com</h2>
<table style="font-family:sans-serif;font-size:14px;border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#6B7563;vertical-align:top">${k}</td><td style="padding:4px 0;white-space:pre-wrap">${esc(v)}</td></tr>`)
    .join('')}</table>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: [TO],
      reply_to: entry.email,
      subject: `Kontaktförfrågan: ${entry.name}${entry.company ? ` (${entry.company})` : ''}`,
      text,
      html,
    }),
  });
  if (!r.ok) console.error('Resend error', r.status, await r.text());
  return r.ok;
}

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
    try { sent = await sendMail(entry); } catch (e) { console.error('Mail failed', e); }
    if (sent) await sql`update setpoynte.contact_submissions set email_sent = true where id = ${row.id}`;
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Contact submit failed', err);
    return res.status(500).json({ error: 'Något gick fel. Försök igen eller mejla oss direkt.' });
  }
}
