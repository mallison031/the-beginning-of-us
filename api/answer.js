export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const answer = request.body?.answer;
  if (answer !== 'yes' && answer !== 'no') {
    return response.status(400).json({ error: 'Unknown answer' });
  }

  const topic = process.env.NTFY_TOPIC;
  if (!topic) return response.status(503).json({ error: 'Not configured' });

  const name = cleanName(request.body?.name);
  const sentAt = new Date().toLocaleString('en-US', { timeZone: 'America/New_York' });
  const result = await fetch(`https://ntfy.sh/${topic}`, {
    method: 'POST',
    headers: { Title: `${name} said ${answer}.`, Priority: 'high', Tags: 'heart' },
    body: `${name} opened the note and chose ${answer.toUpperCase()}.\n\n${sentAt}`,
  });

  if (!result.ok) return response.status(502).json({ error: 'Notification failed' });
  return response.status(204).end();
}

function cleanName(value) {
  if (typeof value !== 'string') return 'Someone';
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return cleaned || 'Someone';
}
