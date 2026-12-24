// Seconds this function may run. The newer model thinks before it answers.
export const config = { maxDuration: 300 };

// The newer model's thinking counts toward its limit, so the limit is higher than the reply needs.
// The older model only runs if the newer one turns the request down.
const MODELS = [
  { model: 'claude-sonnet-5-6', max_tokens: 8000 },
  { model: 'claude-sonnet-4-6', max_tokens: 700 }
];

async function askClaude(prompt) {
  for (const [i, m] of MODELS.entries()) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ ...m, messages: [{ role: 'user', content: prompt }] })
    });
    const data = await r.json().catch(() => ({}));
    const turnedDown = [400, 403, 404].includes(r.status) || (r.ok && data.stop_reason === 'refusal');
    if (turnedDown && i < MODELS.length - 1) {
      console.error(m.model + ' turned the request down, using the older model:', data.error?.message || data.stop_reason || r.status);
      continue;
    }
    if (!r.ok) throw new Error('AI service returned ' + r.status + ': ' + (data.error?.message || 'no detail'));
    if (data.stop_reason === 'refusal') throw new Error('AI declined the request');
    if (data.stop_reason === 'max_tokens') throw new Error('AI response was cut off');
    // Replies can start with a thinking block, so pick out the text by type.
    return (data.content || []).filter(b => b.type === 'text').map(b => b.text || '').join('');
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });


  const {
    clientName, clientBiz, topNames,
    conservativeAnnual, broaderAnnual, mode,
    responseSpeed, referralAsk, reviewStrength, code
  } = req.body || {};

  // The page checks the access code, but this endpoint spends AI credit, so it checks too.
  const validCode = process.env.ACCESS_CODE;
  if (!validCode) return res.status(500).json({ success: false, error: 'Server configuration error. Contact brandon@4thdmc.com.' });
  if (String(code || '').trim() !== validCode) return res.status(401).json({ success: false, error: 'Incorrect access code.' });

  // This text goes into the prompt, so keep it short and on one line.
  const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

  const prompt = `You are a senior business consultant for 4THDMC | EVOLVE LLC. You are in a paid Begin engagement session with ${clip(clientName, 80)} from ${clip(clientBiz, 120)}. Write a short consultant interpretation paragraph (3-4 sentences) based on these revenue leak audit results. Be direct and specific. Do not use hype language. Do not make guarantees. Use words like "estimated" and "suggests." Reference the top leaks by name and dollar amount. End with one sentence identifying the single highest-priority fix.

CRITICAL FORMATTING RULE: Output plain prose only. Do not use markdown formatting of any kind — no asterisks, no bold, no headers, no horizontal rules, no bullet points, no italics. Just plain sentences in a single paragraph, as if speaking directly to the consultant reading it on screen.

Top leaks: ${clip(topNames, 400)}
Conservative annual leak: ${clip(conservativeAnnual, 40)}
Broader opportunity gap: ${clip(broaderAnnual, 40)}
Assumption mode: ${clip(mode, 40)}
Lead response speed: ${clip(responseSpeed, 60)}
Referral ask frequency: ${clip(referralAsk, 60)}
Review strength: ${clip(reviewStrength, 60)}`;

  try {
    const text = (await askClaude(prompt)).trim();
    if (!text) throw new Error('AI response was empty');

    return res.status(200).json({ success: true, text });

  } catch (err) {
    console.error('Synthesize error:', err.message);
    return res.status(500).json({ success: false, error: 'Failed to generate synthesis.' });
  }
}
