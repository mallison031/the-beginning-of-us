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
  const visitor = cleanEmail(request.body?.email);
  const sentAt = new Date().toLocaleString('en-US', { timeZone: 'America/New_York' });
  const title = `${name} said ${answer}.`;

  const results = await Promise.allSettled([
    push(title, `${name} opened the note and chose ${answer.toUpperCase()}.\n\n${sentAt}`),
    visitor
      ? send(visitor, 'Your answer is safe with me.', copy(name, answer, sentAt))
      : send(process.env.NOTIFY_EMAIL, title, `${name} opened the note and chose ${answer.toUpperCase()}.\n\n${sentAt}`),
  ]);
  const delivered = results.some((result) => result.status === 'fulfilled' && result.value);
  console.log('notify', results.map((result) => (result.status === 'fulfilled' ? result.value : result.reason?.message)));

  return delivered
    ? response.status(204).end()
    : response.status(502).json({ error: 'Notification failed' });
}

function copy(name, answer, sentAt) {
  const greeting = name === 'Someone' ? 'Hi,' : `Hi ${name},`;
  return `${greeting}\n\nYou said ${answer.toUpperCase()} — and it has been kept.\n\n${sentAt}\n\n— ${SITE}`;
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

function cleanEmail(value) {
  if (typeof value !== 'string') return '';
  const cleaned = value.trim().toLowerCase().slice(0, 254);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned) ? cleaned : '';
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

async function send(to, subject, text) {
  if (!to) return false;
  const brevoKey = process.env.BREVO_API_KEY;
  const sender = process.env.SENDER_EMAIL;

  if (brevoKey && sender) {
    const result = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': brevoKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: sender, name: SITE },
        to: [{ email: to }],
        subject,
        textContent: text,
      }),
    });
    if (!result.ok) console.log('brevo', result.status, await result.text());
    return result.ok;
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const result = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: `${SITE} <onboarding@resend.dev>`, to: [to], subject, text }),
  });
  if (!result.ok) console.log('resend', result.status, await result.text());
  return result.ok;
}
