// Slows down code guessing. Basic, because this project has no database.
const fails = new Map();
const WINDOW = 15 * 60 * 1000;
function recentFails(ip) {
  const list = (fails.get(ip) || []).filter(t => Date.now() - t < WINDOW);
  fails.set(ip, list);
  return list;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { code } = req.body || {};
  const ip = req.headers['x-real-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (fails.size > 5000) fails.clear();
  if (recentFails(ip).length >= 20) {
    return res.status(429).json({ success: false, error: 'Too many wrong codes. Please try again in 15 minutes.' });
  }

  if (!code || typeof code !== 'string') {
    return res.status(400).json({ success: false, error: 'No access code provided.' });
  }

  const validCode = process.env.ACCESS_CODE;

  if (!validCode) {
    console.error('ACCESS_CODE environment variable not set.');
    return res.status(500).json({ success: false, error: 'Server configuration error. Contact brandon@4thdmc.com.' });
  }

  if (code.trim() !== validCode) {
    recentFails(ip).push(Date.now());
    return res.status(401).json({ success: false, error: 'Incorrect access code.' });
  }

  return res.status(200).json({ success: true });
}
