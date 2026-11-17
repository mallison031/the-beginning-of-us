let lastReported = null;

export function reportAnswer(answer) {
  if (answer === lastReported) return;
  lastReported = answer;
  fetch('/api/answer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ answer }),
    keepalive: true,
  }).catch(() => {});
}
