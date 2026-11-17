const SITE = 'the beginning of us.';

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const answer = request.body?.answer;
  if (answer !== 'yes' && answer !== 'no') {
    return response.status(400).json({ error: 'Unknown answer' });
  }

  const name = cleanName(request.body?.name);
  const sentAt = new Date().toLocaleString('en-US', { timeZone: 'America/New_York' });
  const title = `${name} said ${answer}.`;
  const text = `${name} opened the note and chose ${answer.toUpperCase()}.\n\n${sentAt}`;

  const results = await Promise.allSettled([push(title, text), email(title, text)]);
  const delivered = results.some((result) => result.status === 'fulfilled' && result.value);
  console.log('notify', results.map((result) => (result.status === 'fulfilled' ? result.value : result.reason?.message)));

  return delivered
    ? response.status(204).end()
    : response.status(502).json({ error: 'Notification failed' });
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

async function push(title, message) {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return false;
  const result = await fetch(`https://ntfy.sh/${topic}`, {
    method: 'POST',
    headers: { Title: title, Priority: 'high', Tags: 'heart' },
    body: message,
  });
  return result.ok;
}

async function email(title, message) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL;
  if (!key || !to) return false;
  const result = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: `${SITE} <onboarding@resend.dev>`, to: [to], subject: title, text: message }),
  });
  return result.ok;
}
