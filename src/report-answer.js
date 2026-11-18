let lastReported = null;

export function reportAnswer(answer, name = '') {
  if (answer === lastReported) return;
  lastReported = answer;
  fetch('/api/answer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ answer, name }),
    keepalive: true,
  }).catch(() => {});
}
