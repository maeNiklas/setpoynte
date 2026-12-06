import { db } from '../lib/db.js';
import { sendMail } from '../lib/mail.js';
import { clean, isEmail } from '../lib/auth.js';

// Applications from GTM Engineers / GTM consultants, with an optional CV (PDF or Word).
// The CV arrives base64-encoded in the JSON body; Vercel caps request bodies at 4.5 MB.

const MAX_CV = 3 * 1024 * 1024;
const CV_TYPES = {
  pdf: { mime: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: [0x50, 0x4b, 0x03, 0x04] }, // zip
  doc: { mime: 'application/msword', magic: [0xd0, 0xcf, 0x11, 0xe0] }, // OLE
};

function parseCv(cv) {
  if (!cv || typeof cv !== 'object' || !cv.data) return { cv: null };
  const name = clean(cv.name, 200).replace(/[^\w.\- åäöÅÄÖ]/g, '_') || 'cv';
  const ext = (name.split('.').pop() || '').toLowerCase();
  const type = CV_TYPES[ext];
  if (!type) return { error: 'CV:t måste vara en PDF- eller Word-fil.' };
  const buf = Buffer.from(String(cv.data), 'base64');
  if (!buf.length) return { error: 'CV-filen verkar vara tom.' };
  if (buf.length > MAX_CV) return { error: 'CV-filen får vara högst 3 MB.' };
  if (!type.magic.every((b, i) => buf[i] === b)) return { error: 'CV-filen verkar inte vara en giltig PDF- eller Word-fil.' };
  return { cv: { name, mime: type.mime, buf } };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  if (clean(body.website, 200)) return res.status(200).json({ ok: true }); // honeypot

  const skills = (Array.isArray(body.skills) ? body.skills : []).map((s) => clean(s, 60)).filter(Boolean).slice(0, 30);
  const entry = {
    name: clean(body.name, 200),
    email: clean(body.email, 320),
    phone: clean(body.phone, 50) || null,
    linkedin: clean(body.linkedin, 300) || null,
    location: clean(body.location, 100) || null,
    role: clean(body.role, 100) || null,
    experience: clean(body.experience, 50) || null,
    availability: clean(body.availability, 50) || null,
    available_from: clean(body.available_from, 100) || null,
    tools: clean(body.tools, 2000) || null,
    message: clean(body.message, 5000) || null,
    job_id: Number(body.job_id) || null,
  };
  if (!entry.name || !isEmail(entry.email)) {
    return res.status(400).json({ error: 'Fyll i namn och en giltig e-postadress.' });
  }
  if (body.consent !== true) {
    return res.status(400).json({ error: 'Du behöver godkänna att vi sparar dina uppgifter.' });
  }
  const { cv, error } = parseCv(body.cv);
  if (error) return res.status(400).json({ error });

  try {
    const sql = await db();
    let jobTitle = null;
    if (entry.job_id) {
      const [job] = await sql`select title from setpoynte.jobs where id = ${entry.job_id} and published`;
      if (job) jobTitle = job.title; else entry.job_id = null;
    }
    const [row] = await sql`
      insert into setpoynte.applications ${sql({
        ...entry, skills,
        cv_name: cv?.name ?? null, cv_type: cv?.mime ?? null, cv_size: cv?.buf.length ?? null, cv_data: cv?.buf ?? null,
      })}
      returning id`;

    let sent = false;
    try {
      sent = await sendMail({
        subject: `Konsultansökan: ${entry.name}${jobTitle ? ` – ${jobTitle}` : ''}`,
        heading: 'Ny ansökan från konsultsidan',
        rows: [
          ['Gäller', jobTitle || 'Allmän intresseanmälan'],
          ['Namn', entry.name], ['E-post', entry.email], ['Telefon', entry.phone], ['LinkedIn', entry.linkedin],
          ['Ort', entry.location], ['Roll', entry.role], ['Erfarenhet', entry.experience],
          ['Omfattning', entry.availability], ['Tillgänglig från', entry.available_from],
          ['Kompetenser', skills.join(', ')], ['Verktyg', entry.tools], ['Berättar', entry.message],
          ['CV', cv ? `${cv.name} (bifogat)` : 'Inget CV bifogat'],
        ],
        replyTo: entry.email,
        attachments: cv ? [{ filename: cv.name, content: cv.buf.toString('base64') }] : undefined,
      });
    } catch (e) { console.error('Mail failed', e); }
    if (sent) await sql`update setpoynte.applications set email_sent = true where id = ${row.id}`;
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Apply failed', err);
    return res.status(500).json({ error: 'Något gick fel. Försök igen eller mejla oss direkt.' });
  }
}
