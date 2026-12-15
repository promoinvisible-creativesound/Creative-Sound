// Team only: give someone a Creative Dist license without a payment (artists, press, partners).
//   GET  /api/review/grant-license                       -> the last gifted licenses
//   POST /api/review/grant-license { email, send, note } -> mints a signed key, saves it, optionally emails it
// The key is the same kind the Stripe webhook mints (api/_lib/license.js), so the plugin accepts it.
// It is stored under the person's email: they see it in their account as soon as they sign up or sign in with it.
const crypto = require('crypto');
const { Resend } = require('resend');
const { sql } = require('./db');
const { getSession } = require('./auth');
const { isAdmin } = require('./account');
const { generateLicenseKey } = require('./license');
const tpl = require('./emailTemplate');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function recent() {
  return sql`SELECT email, license_key, created_at, stripe_session_id FROM licenses WHERE stripe_session_id LIKE 'gift-%' ORDER BY created_at DESC LIMIT 30`;
}

async function handleGrant(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = getSession(req);
  if (!session) { res.status(401).json({ error: 'Please sign in.' }); return; }
  if (!isAdmin(session)) { res.status(403).json({ error: 'Not allowed.' }); return; }
  try {
    if (req.method === 'GET') { res.status(200).json({ gifts: await recent() }); return; }
    if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }
    const b = req.body || {};
    const email = String(b.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 200) { res.status(400).json({ error: 'Enter a valid email address.' }); return; }
    const key = generateLicenseKey();
    await sql`INSERT INTO licenses (email, license_key, stripe_session_id, amount_total, currency) VALUES (${email}, ${key}, ${'gift-' + crypto.randomBytes(8).toString('hex')}, 0, 'eur')`;

    let emailed = false;
    if (b.send === true && process.env.RESEND_API_KEY) {
      try {
        const site = (process.env.SITE_URL || 'https://creativesound.io').replace(/\/$/, '');
        const note = String(b.note || '').replace(/\s+/g, ' ').trim().slice(0, 300);
        const resend = new Resend(process.env.RESEND_API_KEY);
        const { error } = await resend.emails.send({
          from: process.env.FROM_EMAIL, to: email, replyTo: 'hello@creativesound.io', subject: 'Your Creative Dist license',
          html: tpl.renderEmail({
            siteUrl: site, preheader: 'Your Creative Dist license key and downloads.', kicker: 'Creative Dist 2.0', title: 'Your license',
            content: [
              tpl.paragraph('We set up a Creative Dist 2.0 license for you. Your key and the installers are below.'),
              note ? tpl.note(note, { tone: 'ok' }) : '',
              tpl.codeBlock('License key', key),
              `<div style="margin-top:22px;">${tpl.button(`${site}/assets/downloads/Creative-Dist-Mac.zip`, 'Download for macOS')}${tpl.button(`${site}/assets/downloads/Creative-Dist-Windows.zip`, 'Download for Windows')}</div>`,
              tpl.steps([
                'Download the installer for your system and run it.',
                'Open Creative Dist in your DAW. On first launch, paste your license key into the activation screen.',
                `Create an account on ${site.replace(/^https?:\/\//, '')} with this email address (${email}) and your key and downloads will be in your account.`,
              ]),
            ].join(''),
          }),
        });
        if (error) console.error('grant email error:', error); else emailed = true;
      } catch (err) { console.error('grant email error:', err); }
    }
    res.status(200).json({ ok: true, email, key, emailed, gifts: await recent() });
  } catch (err) {
    console.error('grant license error:', err);
    res.status(500).json({ error: 'Could not create the license. Check that CREATIVEDIST_PRIVATE_KEY is set.' });
  }
}

module.exports = { handleGrant };
