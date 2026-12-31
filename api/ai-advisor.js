/* Vercel Serverless Function: POST /api/ai-advisor
   Studies a shopkeeper's last 6 months of profit, loss, sales, expenses, investments,
   and overdue credit using Gemini (Interactions API v1, gemini-helium), and answers
   their questions with practical, India-ready shop advice.
   Requires GEMINI_API_KEY in Vercel Project Settings -> Environment Variables. */
'use strict';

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
      error: 'GEMINI_API_KEY is not configured yet. Using built-in 6-month smart advisor.'
    });
  }

  const body = parseBody(req);
  const question = String((body && body.question) || '').trim().slice(0, 1200);
  if (!question) {
    return res.status(400).json({ error: 'Please ask a question.' });
  }

  const lang = (body && body.lang === 'hi') ? 'hi' : 'en';
  const summary = (body && body.summary && typeof body.summary === 'object') ? body.summary : {};
  const history = Array.isArray(body && body.history) ? body.history.slice(-6) : [];

  const systemGuide = [
    'You are Kaamsetu AI, a practical business advisor for Indian shopkeepers (kirana, retail, medical, salon, wholesale).',
    'Always ground your advice in the exact 6-month numbers provided below (profit, loss/expenses, net, revenue, investments, overdue credit).',
    'Explain clearly what is increasing or decreasing, why it matters, and give 3 to 5 concise, actionable steps.',
    'If the shopkeeper asks about overdue borrowers/lenders, draft a polite WhatsApp reminder hint and remind them they can use the one-tap WhatsApp reminder buttons below with their phone/QR.',
    lang === 'hi'
      ? 'Reply in simple, natural Hindi (Devanagari) with ₹ rupee figures.'
      : 'Reply in simple, clear English (or Hindi if the user writes in Hindi/Hinglish) with ₹ rupee figures.',
    'Keep the response friendly, structured, and easy to scan on a phone screen (under 220 words).'
  ].join('\n');

  const historyText = history
    .filter(m => m && (m.role === 'user' || m.role === 'ai') && typeof m.text === 'string')
    .map(m => `${m.role === 'user' ? 'Shopkeeper' : 'Kaamsetu AI'}: ${m.text.slice(0, 400)}`)
    .join('\n');

  const prompt = [
    systemGuide,
    '',
    '6-Month Shop Data (JSON):',
    JSON.stringify(summary),
    historyText ? '\nRecent conversation:\n' + historyText : '',
    `\nShopkeeper question:\n${question}`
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
        input: [{ type: 'text', text: prompt }]
      })
    });

    const data = await geminiRes.json().catch(() => ({}));
    if (!geminiRes.ok) {
      const msg = (data && data.error && data.error.message) || `Gemini API returned HTTP ${geminiRes.status}`;
      return res.status(geminiRes.status >= 400 && geminiRes.status < 600 ? geminiRes.status : 502).json({ error: msg });
    }

    const answer = extractOutputText(data).trim();
    if (!answer) {
      return res.status(502).json({ error: 'AI returned an empty response. Please try again.' });
    }

    return res.status(200).json({ ok: true, answer, model: 'gemini-helium' });
  } catch (err) {
    return res.status(502).json({ error: 'Could not reach Gemini AI right now.' });
  }
};
