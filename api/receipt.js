const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const email = typeof request.body?.email === 'string' ? request.body.email.trim() : '';
  if (email.length > 254 || !EMAIL.test(email)) {
    return response.status(400).json({ error: 'That email looks a little off' });
  }

  const answer = request.body?.answer;
  if (answer !== 'yes' && answer !== 'no') {
    return response.status(400).json({ error: 'Unknown answer' });
  }

  const webhook = process.env.MAIL_WEBHOOK_URL;
  if (!webhook) return response.status(503).json({ error: 'Mail is not set up' });

  const name = cleanName(request.body?.name);
  const at = Date.now();
  const token = Buffer.from(JSON.stringify({ n: name === 'Someone' ? '' : name, a: answer, t: at })).toString('base64url');
  const site = (process.env.SITE_URL || request.headers.origin || '').replace(/\/$/, '');
  const link = `${site}/#receipt=${token}`;
  const when = new Date(at).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'long', timeStyle: 'short' });

  const text = [
    name === 'Someone' ? 'Hi,' : `Hi ${name},`,
    '',
    `You said ${answer} on ${when}.`,
    '',
    'Here is your receipt. It lives at this link, exactly like this, for as long as you keep it:',
    link,
    '',
    'the beginning of us.',
  ].join('\n');

  let result;
  try {
    result = await fetch(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ to: email, subject: 'Your receipt — the beginning of us.', text }),
    });
  } catch {
    return response.status(502).json({ error: 'Mail did not go through' });
  }

  if (!result.ok) return response.status(502).json({ error: 'Mail did not go through' });

  // Apps Script answers 200 even when it fails, sometimes with an HTML error page.
  let confirmed = false;
  try {
    const type = result.headers?.get?.('content-type') || '';
    const raw = (await result.text()).trim();
    if (type.includes('text/html')) confirmed = false;
    else if (!raw) confirmed = true;
    else confirmed = JSON.parse(raw).ok !== false;
  } catch {
    confirmed = false;
  }

  if (!confirmed) return response.status(502).json({ error: 'Mail did not go through' });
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
