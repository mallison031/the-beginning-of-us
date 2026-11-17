export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const answer = request.body?.answer;
  if (answer !== 'yes' && answer !== 'no') {
    return response.status(400).json({ error: 'Unknown answer' });
  }

  const key = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL;
  if (!key || !to) {
    return response.status(503).json({ error: 'Not configured' });
  }

  const sentAt = new Date().toLocaleString('en-US', { timeZone: 'America/New_York' });
  const body = {
    from: 'the beginning of us. <onboarding@resend.dev>',
    to: [to],
    subject: answer === 'yes' ? 'She said yes.' : 'She said no.',
    text: answer === 'yes'
      ? `She opened the note and chose YES.\n\n${sentAt}`
      : `She opened the note and chose NO.\n\n${sentAt}`,
  };

  const result = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!result.ok) return response.status(502).json({ error: 'Email failed' });
  return response.status(204).end();
}
