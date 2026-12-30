/* Vercel Serverless Function: GET /api/health
   Lightweight deployment readiness check (never exposes secret values). */
'use strict';

module.exports = function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  return res.status(200).json({
    ok: true,
    service: 'kaamsetu',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    node: process.version,
    timestamp: new Date().toISOString()
  });
};
