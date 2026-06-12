// NutriScan Proxy Server — deploy FREE on Render.com
// Set ANTHROPIC_API_KEY as an Environment Variable in your Render dashboard.

const express = require('express');
const app = express();
app.use(express.json({ limit: '10mb' }));

// Allow your HTML app to call this from any browser
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Simple rate limit: max 20 requests per IP per hour
const ratemap = {};
app.use((req, res, next) => {
  if (req.method !== 'POST') return next();
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  if (!ratemap[ip]) ratemap[ip] = [];
  ratemap[ip] = ratemap[ip].filter(t => now - t < 3600000);
  if (ratemap[ip].length >= 20) {
    return res.status(429).json({ error: { message: 'Too many requests. Please wait a while before trying again.' } });
  }
  ratemap[ip].push(now);
  next();
});

// ── Main proxy endpoint ──
app.post('/analyze', async (req, res) => {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: { message: 'Server misconfigured: ANTHROPIC_API_KEY environment variable is not set.' } });
  }

  try {
    // Forward the full Anthropic-format request body from the HTML app
    const anthropicResponse = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(req.body)  // pass model, max_tokens, system, messages straight through
    });

    const data = await anthropicResponse.json();

    if (!anthropicResponse.ok) {
      return res.status(anthropicResponse.status).json(data);
    }

    res.json(data);
  } catch (err) {
    console.error('Proxy error:', err);
    res.status(500).json({ error: { message: 'Proxy server error: ' + err.message } });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`NutriScan proxy running on port ${PORT}`));
