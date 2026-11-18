let lastReported = null;

export function reportAnswer(answer, { name = '', email = '' } = {}) {
  if (answer === lastReported) return;
  lastReported = answer;
  fetch('/api/answer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ answer, name, email }),
    keepalive: true,
  }).catch(() => {});
}
