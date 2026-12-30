/* Vercel Serverless Function: POST /api/scan-bill
   Analyzes an uploaded bill/parchi/stock photo with Gemini Vision (Interactions API)
   and returns a clean JSON array of { item_name, quantity, price }.
   Requires GEMINI_API_KEY in Vercel Project Settings -> Environment Variables. */
'use strict';

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif'
]);

const MAX_BASE64_LEN = 8 * 1024 * 1024; // ~6 MB binary image

const RESPONSE_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      item_name: { type: 'string', description: 'Name of the product/item in English or Hindi as written.' },
      quantity: { type: 'number', description: 'Numeric quantity. Use 0 if unclear or missing.' },
      price: { type: 'number', description: 'Numeric unit price or line price in INR. Use 0 if unclear or missing.' }
    },
    required: ['item_name', 'quantity', 'price']
  }
};

function extractOutputText(payload) {
  if (!payload || typeof payload !== 'object') return '';
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) return payload.output_text;
  const steps = Array.isArray(payload.steps) ? payload.steps : [];
  let text = '';
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (!step || step.type !== 'model_output') continue;
    const parts = Array.isArray(step.content) ? step.content : [];
    const chunk = parts.filter(p => p && p.type === 'text' && typeof p.text === 'string').map(p => p.text).join('');
    if (chunk) { text = chunk + text; break; }
  }
  return text;
}

function normalizeItems(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(it => ({
      item_name: String((it && (it.item_name ?? it.name)) || '').trim(),
      quantity: Math.max(0, Number(it && (it.quantity ?? it.qty)) || 0),
      price: Math.max(0, Number(it && (it.price ?? it.rate)) || 0)
    }))
    .filter(it => it.item_name.length > 0);
}

function parseBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    try { return JSON.parse(req.body); } catch (_) { return null; }
  }
  return null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      code: 'MISSING_GEMINI_KEY',
      error: 'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Vercel Project Settings → Environment Variables and redeploy.'
    });
  }

  const body = parseBody(req);
  const rawImage = body && (body.imageBase64 || body.image);
  if (!rawImage) {
    return res.status(400).json({ error: 'Please upload an image.' });
  }

  let base64 = String(rawImage).trim();
  let mimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();

  // Strip optional data URL prefix if client sent one
  const match = base64.match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    mimeType = match[1].toLowerCase();
    base64 = match[2];
  }
  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';

  if (!ALLOWED_MIME.has(mimeType)) {
    return res.status(400).json({ error: 'Unsupported image format. Use JPG, PNG, WebP, or HEIC.' });
  }
  if (!base64 || base64.length > MAX_BASE64_LEN) {
    return res.status(413).json({ error: 'Image is too large. Please upload a smaller photo (under 6 MB).' });
  }

  const prompt = [
    'You are an expert OCR assistant for Indian shopkeepers (kirana, medical, general, wholesale stores).',
    'Carefully inspect this photo of a handwritten parchi, printed bill/invoice, or shop items.',
    'Extract EVERY line item visible into a clean JSON array where each element has:',
    '- item_name: clear name of the item (keep original English or Hindi text, concise)',
    '- quantity: numeric quantity (use 0 if missing or unreadable)',
    '- price: numeric price in INR (use 0 if missing or unreadable)',
    'Do not include totals, taxes, subtotals, dates, phone numbers, or shop headers as items.',
    'Return ONLY the JSON array matching the schema.'
  ].join('\n');

  try {
    const geminiRes = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        model: 'gemini-helium',
        store: false,
        input: [
          { type: 'text', text: prompt },
          { type: 'image', data: base64, mime_type: mimeType }
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA
        }
      })
    });

    const data = await geminiRes.json().catch(() => ({}));
    if (!geminiRes.ok) {
      const msg = (data && data.error && data.error.message) || `Gemini API returned HTTP ${geminiRes.status}`;
      return res.status(geminiRes.status >= 400 && geminiRes.status < 600 ? geminiRes.status : 502).json({ error: msg });
    }

    const rawText = extractOutputText(data).trim();
    if (!rawText) {
      return res.status(200).json({ items: [] });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_) {
      const fence = rawText.match(/\[[\s\S]*\]/);
      parsed = fence ? JSON.parse(fence[0]) : [];
    }

    return res.status(200).json({ items: normalizeItems(parsed) });
  } catch (err) {
    return res.status(502).json({ error: 'Failed to analyze image with Gemini Vision. Please try again.' });
  }
};
