// Plugin downloads (Creative Dist and Creative Reverse), for signed-in accounts that follow us on Instagram (asked once).
//   GET /api/download?f=mac|win|reverse-mac|reverse-win -> 302 to the installer's Dropbox link (signed in), else to the sign-up page
//   GET|POST /api/review/download-upload?f=mac|win   -> admin: upload link for a new build / size of the stored one
// The installers live in Dropbox, not in the website files: the site only hands the link to signed-in accounts.
const { sql } = require('./db');
const { getSession } = require('./auth');
const { isAdmin } = require('./account');
const dropbox = require('./dropbox');

// "shared" is the Dropbox shared link of each installer (dl=1 starts the download right away).
// To publish a new build, replace the file in Dropbox (same name, same link): nothing to change here.
const FILES = {
  mac: {
    path: '/downloads/Creative-Dist-Mac.zip', name: 'Creative-Dist-Mac.zip',
    shared: 'https://www.dropbox.com/scl/fi/1a9o39xn84p1q0fg9k6a0/Creative-Dist-2.0.1-macOS-v2.zip?rlkey=i58ypf674ryscrx96oykaaxq4&st=efr1xfec&dl=1',
  },
  win: {
    path: '/downloads/Creative-Dist-Windows.zip', name: 'Creative-Dist-Windows.zip',
    shared: 'https://www.dropbox.com/scl/fi/lvp1uq9hwmlfpzquj0flf/Creative-Dist-Windows.zip?rlkey=nymdyh9ijqz165kfcfczkxai1&st=aand4y6c&dl=1',
  },
  'reverse-mac': {
    path: '/downloads/Creative-Reverse-Mac.zip', name: 'Creative-Reverse-Mac.zip',
    shared: 'https://www.dropbox.com/scl/fi/duggjc4mlnojgh41y5nxa/Creative-Reverse-0.14.22-Installer-Mac.pkg.zip?rlkey=2zp922f2vi18tgufuaxf96l5t&st=n5jply5f&dl=1',
  },
  'reverse-win': {
    path: '/downloads/Creative-Reverse-Windows.zip', name: 'Creative-Reverse-Windows.zip',
    shared: 'https://www.dropbox.com/scl/fi/yvwr7e5pvkswhoruj86w3/Creative-Reverse-0.14.22-Windows-Setup.zip?rlkey=9m18cxdtxs97fxu0fv0npmj60&st=uijr242s&dl=1',
  },
};

let ready = null;
function ensureTable() {
  if (!ready) {
    ready = sql`CREATE TABLE IF NOT EXISTS download_log (id BIGSERIAL PRIMARY KEY, user_id INTEGER NOT NULL, file TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`
      .then(() => sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS ig_follow_at TIMESTAMPTZ`)
      .catch((err) => { ready = null; throw err; });
  }
  return ready;
}

async function handleDownload(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const which = String((req.query && req.query.f) || '');
  const file = FILES[which];
  if (!file) { res.status(404).json({ error: 'Unknown download.' }); return; }
  const session = getSession(req);
  if (!session) {
    res.writeHead(302, { Location: `/signup.html?next=${encodeURIComponent(`/api/download?f=${which}`)}` });
    res.end();
    return;
  }
  // Second lock: the account must have gone through the "follow us on Instagram" page once.
  // Instagram has no way to confirm a follow, so the page's confirmation is what we record.
  try {
    await ensureTable();
    if (String(req.query.followed || '') === '1') await sql`UPDATE users SET ig_follow_at = now() WHERE id = ${session.uid} AND ig_follow_at IS NULL`;
    const [row] = await sql`SELECT ig_follow_at FROM users WHERE id = ${session.uid}`;
    if (row && !row.ig_follow_at) {
      res.writeHead(302, { Location: `/unlock.html?f=${which}` });
      res.end();
      return;
    }
  } catch (err) { console.error('download follow check error:', err); }
  try {
    const link = file.shared;
    try { await ensureTable(); await sql`INSERT INTO download_log (user_id, file) VALUES (${session.uid}, ${which})`; } catch (err) { console.error('download log error:', err); }
    res.writeHead(302, { Location: link });
    res.end();
  } catch (err) {
    console.error('download error:', err);
    res.status(500).json({ error: 'Could not prepare the download. Please try again.' });
  }
}

async function handleUpload(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const session = getSession(req);
  if (!session) { res.status(401).json({ error: 'Please sign in.' }); return; }
  if (!isAdmin(session)) { res.status(403).json({ error: 'Not allowed.' }); return; }
  const file = FILES[String((req.query && req.query.f) || '')];
  if (!file) { res.status(404).json({ error: 'Unknown download.' }); return; }
  try {
    if (req.method === 'GET') { res.status(200).json({ path: file.path, size: await dropbox.fileSize(file.path) }); return; }
    if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }
    res.status(200).json({ path: file.path, uploadUrl: await dropbox.uploadLink(file.path) });
  } catch (err) {
    console.error('download upload error:', err);
    res.status(500).json({ error: 'Dropbox is not available.' });
  }
}

module.exports = { handleDownload, handleUpload };
