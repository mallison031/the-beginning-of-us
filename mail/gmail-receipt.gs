// Mail receipts through your own Gmail — no extra account, no credentials in the site.
//
// One-time setup, about two minutes:
//   1. Open https://script.google.com and sign in with the Gmail account that should send the receipts.
//   2. New project → replace the code with this file → Save.
//   3. Deploy → New deployment → gear icon → Web app.
//      Description: receipts. Execute as: Me. Who has access: Anyone. → Deploy.
//   4. Authorize it when Google asks (it is your own script sending your own mail).
//   5. Copy the Web app URL (it ends in /exec) and add it to the Vercel project as
//      MAIL_WEBHOOK_URL (Production), then redeploy.

function doPost(e) {
  var payload;
  try {
    payload = JSON.parse(e.postData.contents);
  } catch (error) {
    return reply({ error: 'bad body' });
  }

  var to = String(payload.to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to)) return reply({ error: 'bad email' });

  var guard = 'sent:' + to;
  if (CacheService.getScriptCache().get(guard)) return reply({ ok: true, skipped: true });
  CacheService.getScriptCache().put(guard, '1', 120);

  MailApp.sendEmail({
    to: to,
    subject: String(payload.subject || 'Your receipt'),
    body: String(payload.text || ''),
    name: 'the beginning of us.'
  });

  return reply({ ok: true });
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
