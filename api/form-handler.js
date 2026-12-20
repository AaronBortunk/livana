// Contact form handler.
//
// A port of public/form-handler.php for Vercel, which doesn't run PHP. Same
// request fields, validation, JSON responses and HTML email; the mail goes
// out through Resend instead of PHP's mail().
//
// Needs RESEND_API_KEY in the Vercel project's environment variables (a
// send-only key is enough). FORM_TO and RESEND_FROM override the recipient
// and the sender without a code change.

import { createHash } from 'node:crypto';

const RECEIVING_EMAIL = process.env.FORM_TO || 'info@jaardesign.com';
const SUBJECT_PREFIX = '[Livana Soul Doula]';
const FROM = process.env.RESEND_FROM || 'Livana Soul Doula <site@mail.jaardesign.com>';

const ALLOWED_ORIGINS = ['https://livanasouldoula.com', 'https://www.livanasouldoula.com'];

const CONSULTATION_MAP = {
  yes: "Yes, I'd like to schedule a consultation",
  no: 'No, I have other questions',
  maybe: "I'm not sure yet",
};

const FAILURE = 'Something went wrong. Please email livana@livanasouldoula.com directly.';

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const nl2br = (s) => s.replace(/(\r\n|\n|\r)/g, '<br />$1');

const field = (input, key, fallback = '') => {
  const v = input?.[key];
  return v === undefined || v === null ? fallback : String(v).trim();
};

// "Dec 18, 2026 · 1:45 PM EST", as PHP's date('M j, Y · g:i A T') wrote it.
function timestamp() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.month} ${p.day}, ${p.year} · ${p.hour}:${p.minute} ${p.dayPeriod} ${p.timeZoneName}`;
}

function buildHtml({ name, email, phone, consultationLabel, message }) {
  const serif = "font-family:'Georgia',serif;";
  const labelStyle = 'margin:0;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#6b7280;';

  let html = '<!DOCTYPE html>';
  html += '<html lang="en"><head><meta charset="UTF-8"/>';
  html += '<meta name="viewport" content="width=device-width,initial-scale=1"/>';
  html += '<title>New Inquiry</title></head>';
  html += `<body style="margin:0;padding:0;background:#f8f4ff;${serif}">`;

  html += '<table width="100%" cellpadding="0" cellspacing="0" style="background:#f8f4ff;padding:40px 0;">';
  html += '<tr><td align="center">';
  html += '<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">';

  html += '<tr><td style="background:linear-gradient(135deg,#6b5b95,#8b7faa);border-radius:12px 12px 0 0;padding:36px 40px;">';
  html += '<table width="100%" cellpadding="0" cellspacing="0"><tr>';
  html += '<td>';
  html += '<p style="margin:0 0 4px 0;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;color:rgba(255,255,255,0.6);">Livana Soul Doula</p>';
  html += `<h1 style="margin:0;font-size:22px;font-weight:400;color:#ffffff;letter-spacing:0.02em;${serif}">New Contact Inquiry</h1>`;
  html += '</td>';
  html += '<td align="right" style="vertical-align:middle;">';
  html += '<span style="display:inline-block;background:rgba(255,255,255,0.15);color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;padding:6px 14px;border-radius:100px;">New Message</span>';
  html += '</td>';
  html += '</tr></table>';
  html += '</td></tr>';

  html += '<tr><td style="background:#ffffff;padding:36px 40px;">';

  html += '<p style="margin:0 0 20px 0;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#6b7280;">Contact Details</p>';

  html += '<table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">';

  html += '<tr>';
  html += '<td style="padding:12px 16px;background:#f9fafb;border-radius:8px 8px 0 0;border-bottom:1px solid #e5e7eb;width:160px;">';
  html += `<p style="${labelStyle}">Name</p>`;
  html += '</td>';
  html += '<td style="padding:12px 16px;background:#f9fafb;border-radius:8px 8px 0 0;border-bottom:1px solid #e5e7eb;">';
  html += `<p style="margin:0;font-size:14px;color:#111827;${serif}">${esc(name)}</p>`;
  html += '</td>';
  html += '</tr>';

  html += '<tr>';
  html += '<td style="padding:12px 16px;background:#ffffff;border-bottom:1px solid #e5e7eb;">';
  html += `<p style="${labelStyle}">Email</p>`;
  html += '</td>';
  html += '<td style="padding:12px 16px;background:#ffffff;border-bottom:1px solid #e5e7eb;">';
  html += `<a href="mailto:${esc(email)}" style="font-size:14px;color:#6b5b95;text-decoration:none;${serif}">${esc(email)}</a>`;
  html += '</td>';
  html += '</tr>';

  if (phone !== '') {
    html += '<tr>';
    html += '<td style="padding:12px 16px;background:#f9fafb;border-bottom:1px solid #e5e7eb;">';
    html += `<p style="${labelStyle}">Phone</p>`;
    html += '</td>';
    html += '<td style="padding:12px 16px;background:#f9fafb;border-bottom:1px solid #e5e7eb;">';
    html += `<a href="tel:${esc(phone)}" style="font-size:14px;color:#6b5b95;text-decoration:none;${serif}">${esc(phone)}</a>`;
    html += '</td>';
    html += '</tr>';
  }

  html += '<tr>';
  html += '<td style="padding:12px 16px;background:#ffffff;border-radius:0 0 0 8px;">';
  html += `<p style="${labelStyle}">Consultation</p>`;
  html += '</td>';
  html += '<td style="padding:12px 16px;background:#ffffff;border-radius:0 0 8px 0;">';
  html += `<p style="margin:0;font-size:14px;color:#111827;${serif}">${esc(consultationLabel)}</p>`;
  html += '</td>';
  html += '</tr>';

  html += '</table>';

  html += '<p style="margin:0 0 12px 0;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#6b7280;">Message</p>';
  html += '<div style="background:#f8f4ff;border-left:3px solid #8b7faa;border-radius:0 8px 8px 0;padding:18px 20px;">';
  html += `<p style="margin:0;font-size:14px;color:#374151;line-height:1.75;${serif}font-style:italic;">${nl2br(esc(message))}</p>`;
  html += '</div>';

  html += '</td></tr>';

  html += '<tr><td style="background:#f9fafb;border-top:1px solid #e5e7eb;border-radius:0 0 12px 12px;padding:20px 40px;">';
  html += '<table width="100%" cellpadding="0" cellspacing="0"><tr>';
  html += '<td><p style="margin:0;font-size:11px;color:#9ca3af;">Submitted via <a href="https://livanasouldoula.com" style="color:#6b5b95;text-decoration:none;">livanasouldoula.com</a></p></td>';
  html += `<td align="right"><p style="margin:0;font-size:11px;color:#9ca3af;">${timestamp()}</p></td>`;
  html += '</tr></table>';
  html += '</td></tr>';

  html += '</table>';
  html += '</td></tr></table>';
  html += '</body></html>';
  return html;
}

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.includes(origin)) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const send = (status, body) => res.status(status).send(JSON.stringify(body));

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return send(405, { success: false, message: 'Method not allowed' });

  let input = req.body;
  if (typeof input === 'string') {
    try { input = JSON.parse(input); } catch { input = null; }
  }
  if (!input || typeof input !== 'object') input = {};

  const name = field(input, 'name');
  const email = field(input, 'email');
  const phone = field(input, 'phone');
  const consultation = field(input, 'consultation');
  const message = field(input, 'message');

  const errors = [];
  if (name === '') errors.push('Name is required.');
  if (email === '' || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(email)) {
    errors.push('A valid email address is required.');
  }
  if (message === '') errors.push('Message is required.');
  if (errors.length) return send(422, { success: false, message: errors.join(' ') });

  const consultationLabel = CONSULTATION_MAP[consultation] ?? 'Not specified';
  const subject = `${SUBJECT_PREFIX} New Inquiry from ${name}`.replace(/[\r\n]+/g, ' ');
  const html = buildHtml({ name, email, phone, consultationLabel, message });

  // Vercel variable names are case-sensitive; accept the key however it was capitalized.
  const keyName = Object.keys(process.env).find((k) => k.toUpperCase() === 'RESEND_API_KEY');
  const apiKey = keyName ? process.env[keyName] : undefined;
  if (!apiKey) {
    console.error('RESEND_API_KEY is not set');
    return send(500, { success: false, message: FAILURE });
  }

  // Display name for Reply-To, without anything that could break the header.
  const replyName = name.replace(/[\r\n<>"\\,;:@]+/g, ' ').replace(/\s+/g, ' ').trim();
  const replyTo = replyName ? `${replyName} <${email}>` : email;

  // A double-click or a retried request sends one email, not two.
  const idempotencyKey = createHash('sha256').update(JSON.stringify(input)).digest('hex');

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `form-${idempotencyKey}`,
      },
      body: JSON.stringify({ from: FROM, to: [RECEIVING_EMAIL], reply_to: replyTo, subject, html }),
    });
    if (!r.ok) {
      console.error(`Resend failed for inquiry from ${email}: ${r.status} ${await r.text()}`);
      return send(500, { success: false, message: FAILURE });
    }
  } catch (err) {
    console.error(`Resend request failed for inquiry from ${email}:`, err);
    return send(500, { success: false, message: FAILURE });
  }

  return send(200, { success: true, message: "Thank you \u2014 I'll respond within 24-48 hours." });
}
