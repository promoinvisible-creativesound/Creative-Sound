// Creative Dist downloads, for signed-in accounts only.
//   GET /api/download?f=mac|win                      -> 302 to a short-lived Dropbox link (signed in), else to the sign-up page
//   GET|POST /api/review/download-upload?f=mac|win   -> admin: upload link for a new build / size of the stored one
// The installers live in Dropbox (/downloads), not in the website files: nobody can fetch them without an account.
const { sql } = require('./db');
const { getSession } = require('./auth');
const { isAdmin } = require('./account');
const dropbox = require('./dropbox');

const FILES = {
  mac: { path: '/downloads/Creative-Dist-Mac.zip', name: 'Creative-Dist-Mac.zip' },
  win: { path: '/downloads/Creative-Dist-Windows.zip', name: 'Creative-Dist-Windows.zip' },
};

let ready = null;
function ensureTable() {
  if (!ready) {
    ready = sql`CREATE TABLE IF NOT EXISTS download_log (id BIGSERIAL PRIMARY KEY, user_id INTEGER NOT NULL, file TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`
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
  try {
    if (!(await dropbox.fileSize(file.path))) { res.status(404).json({ error: 'This download is not available right now. Please try again later.' }); return; }
    const link = await dropbox.readLink(file.path);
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
