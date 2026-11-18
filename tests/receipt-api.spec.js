import { test, expect } from '@playwright/test';
import handler from '../api/receipt.js';

function fakeResponse() {
  const state = { status: 200, body: undefined, headers: {}, ended: false };
  const response = {
    setHeader: (key, value) => { state.headers[key] = value; },
    status(code) { state.status = code; return response; },
    json(payload) { state.body = payload; return state; },
    end() { state.ended = true; return state; },
  };
  return { state, response };
}

async function call(body, { webhook, site } = {}) {
  const previous = { webhook: process.env.MAIL_WEBHOOK_URL, site: process.env.SITE_URL };
  if (webhook === undefined) delete process.env.MAIL_WEBHOOK_URL;
  else process.env.MAIL_WEBHOOK_URL = webhook;
  if (site === undefined) delete process.env.SITE_URL;
  else process.env.SITE_URL = site;
  const { state, response } = fakeResponse();
  try {
    await handler({ method: 'POST', body, headers: { origin: 'https://example.test' } }, response);
  } finally {
    for (const [key, value] of [['MAIL_WEBHOOK_URL', previous.webhook], ['SITE_URL', previous.site]]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
  return state;
}

test.describe('POST /api/receipt', () => {
  test('refuses anything that is not an email address', async () => {
    const calls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (...args) => { calls.push(args); return { ok: true }; };
    try {
      const state = await call({ email: 'amara@example', answer: 'yes', name: 'Amara' }, { webhook: 'https://mail.test/hook' });
      expect(state.status).toBe(400);
      expect(calls).toHaveLength(0);
    } finally {
      globalThis.fetch = original;
    }
  });

  test('says so plainly when mail is not configured', async () => {
    const state = await call({ email: 'amara@example.com', answer: 'yes' });
    expect(state.status).toBe(503);
  });

  test('mails a receipt link carrying the name and the answer', async () => {
    const sent = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      sent.push({ url, options });
      return { ok: true, headers: { get: () => 'application/json' }, text: async () => '{"ok":true}' };
    };
    try {
      const state = await call(
        { email: 'amara@example.com', answer: 'no', name: ' Amara  Bello ' },
        { webhook: 'https://mail.test/hook', site: 'https://the-beginning-of-us-note.vercel.app/' },
      );
      expect(state.status).toBe(204);
      expect(sent).toHaveLength(1);
      expect(sent[0].url).toBe('https://mail.test/hook');
      const payload = JSON.parse(sent[0].options.body);
      expect(payload.to).toBe('amara@example.com');
      expect(payload.subject).toContain('receipt');
      expect(payload.text).toContain('Hi Amara Bello,');
      expect(payload.text).toContain('You said no on');
      const link = payload.text.match(/https:\/\/\S+#receipt=\S+/)[0];
      expect(link.startsWith('https://the-beginning-of-us-note.vercel.app/#receipt=')).toBe(true);
      const token = link.split('#receipt=')[1];
      const decoded = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
      expect(decoded.n).toBe('Amara Bello');
      expect(decoded.a).toBe('no');
      expect(typeof decoded.t).toBe('number');
    } finally {
      globalThis.fetch = original;
    }
  });

  test('reports a failed mail instead of pretending it went out', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 500, headers: { get: () => 'application/json' }, text: async () => '' });
    try {
      const state = await call({ email: 'amara@example.com', answer: 'yes', name: 'Amara' }, { webhook: 'https://mail.test/hook' });
      expect(state.status).toBe(502);
    } finally {
      globalThis.fetch = original;
    }
  });

  test('does not trust a 200 that carries an error page', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, headers: { get: () => 'text/html' }, text: async () => '<html>Sorry, unable to open the file</html>' });
    try {
      const state = await call({ email: 'amara@example.com', answer: 'yes', name: 'Amara' }, { webhook: 'https://mail.test/hook' });
      expect(state.status).toBe(502);
    } finally {
      globalThis.fetch = original;
    }
  });

  test('does not trust a webhook that says it did not send', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, headers: { get: () => 'application/json' }, text: async () => '{"ok":false}' });
    try {
      const state = await call({ email: 'amara@example.com', answer: 'yes', name: 'Amara' }, { webhook: 'https://mail.test/hook' });
      expect(state.status).toBe(502);
    } finally {
      globalThis.fetch = original;
    }
  });
});
