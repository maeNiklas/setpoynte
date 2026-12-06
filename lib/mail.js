// Sends notification mail through Resend (https://resend.com).
// The key lives in Vercel as RESEND_API_KEY (or 'sending', the name it was given in the dashboard).
export const TO = process.env.CONTACT_TO || 'niklas@setpoynte.com';
const FROM = process.env.CONTACT_FROM || 'Setpoynte <onboarding@resend.dev>';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * rows: [label, value][] – empty values are skipped.
 * attachments: [{ filename, content (base64) }]
 * Returns true when Resend accepted the mail.
 */
export async function sendMail({ subject, heading, rows, replyTo, attachments }) {
  const key = process.env.RESEND_API_KEY || process.env.sending;
  if (!key) return false;
  const filled = rows.filter(([, v]) => v);
  const text = filled.map(([k, v]) => `${k}: ${v}`).join('\n');
  const html = `<h2 style="font-family:sans-serif">${esc(heading)}</h2>
<table style="font-family:sans-serif;font-size:14px;border-collapse:collapse">${filled
    .map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#6B7563;vertical-align:top">${esc(k)}</td><td style="padding:4px 0;white-space:pre-wrap">${esc(v)}</td></tr>`)
    .join('')}</table>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [TO], reply_to: replyTo, subject, text, html, attachments }),
  });
  if (!r.ok) console.error('Resend error', r.status, await r.text());
  return r.ok;
}
