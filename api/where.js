// Which country is this visitor in? Only used to suggest a flag. Nothing is stored.
export default function where(req, res) {
  const c = String(req.headers['x-vercel-ip-country'] || '').toLowerCase(); res.setHeader('Cache-Control', 'private, no-store'); res.status(200).json({ country: /^[a-z]{2}$/.test(c) ? c : null });
}
