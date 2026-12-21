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

  const prompt = `You are a senior business consultant for 4THDMC | EVOLVE LLC. You are in a paid Begin engagement session with ${clientName} from ${clientBiz}. Write a short consultant interpretation paragraph (3-4 sentences) based on these revenue leak audit results. Be direct and specific. Do not use hype language. Do not make guarantees. Use words like "estimated" and "suggests." Reference the top leaks by name and dollar amount. End with one sentence identifying the single highest-priority fix.

CRITICAL FORMATTING RULE: Output plain prose only. Do not use markdown formatting of any kind — no asterisks, no bold, no headers, no horizontal rules, no bullet points, no italics. Just plain sentences in a single paragraph, as if speaking directly to the consultant reading it on screen.

Top leaks: ${topNames}
Conservative annual leak: ${conservativeAnnual}
Broader opportunity gap: ${broaderAnnual}
Assumption mode: ${mode}
Lead response speed: ${responseSpeed}
Referral ask frequency: ${referralAsk}
Review strength: ${reviewStrength}`;

  try {
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 400,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    const data = await anthropicRes.json();
    const text = (data.content || []).map(b => b.text || '').join('').trim();

    return res.status(200).json({ success: true, text });

  } catch (err) {
    console.error('Synthesize error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate synthesis.' });
  }
}
