import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-400-italic.css';
import '@fontsource/caveat/latin-400.css';
import './style.css';
import { invitation } from './invitation.js';
import { startIntroAudio } from './intro-audio.js';
import { reportAnswer } from './report-answer.js';

const icons = {
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="m8 5 11 7-11 7Z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1 0l2.9-2.9a5 5 0 0 0-7.1-7.1L11.5 4.4M14 11a5 5 0 0 0-7.1 0L4 13.9a5 5 0 0 0 7.1 7.1l1.4-1.4"/>',
  check: '<path d="m5 13 4 4L19 7"/>',
};
const icon = (name, className = '') => `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

function encodeReceipt(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeReceipt(token) {
  try {
    const binary = atob(token.replace(/-/g, '+').replace(/_/g, '/'));
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0))));
    if (data.a !== 'yes' && data.a !== 'no') return null;
    return {
      name: typeof data.n === 'string' ? data.n.slice(0, 40) : '',
      answer: data.a,
      at: Number(data.t) || 0,
    };
  } catch {
    return null;
  }
}

let visitorAnswer = null;

function buildReceipt(answer) {
  visitorAnswer = { name: visitorName, answer, at: Date.now() };
  const token = encodeReceipt({ n: visitorAnswer.name, a: answer, t: visitorAnswer.at });
  return `${window.location.origin}${window.location.pathname}#receipt=${token}`;
}

function receiptFromUrl() {
  const match = window.location.hash.match(/^#receipt=([A-Za-z0-9_-]+)$/);
  return match ? decodeReceipt(match[1]) : null;
}

const receiptFromUrlValue = receiptFromUrl();

const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
let motionEnabled = !motionPreference.matches;
let currentView = 'intro';
let noDodges = 0;
let noKeyboardMode = false;
let opening = false;
let coverOpen = true;
let activeAnimations = [];
let burstTimer;

const doodleHeart = `<svg viewBox="0 0 86 82" fill="none" aria-hidden="true"><path d="M41 69C30 60 4 42 10 23c5-16 25-15 32 1C48 5 70 9 75 24c7 21-20 37-34 45Z" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="m69 6 6-4m5 12 4-1M5 56l-3 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const handArrow = `<svg viewBox="0 0 110 64" fill="none" aria-hidden="true"><path d="M4 5c17 31 60 1 72 21 7 12-5 25-24 25m0 0 11-11M52 51l14 7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const app = document.querySelector('#app');
app.innerHTML = `
  <div class="site-shell" inert>
    <header class="site-header">
      <a class="wordmark" href="#" aria-label="The beginning of us — return to the envelope">
        ${icon('heart')}<span>the beginning of us<span class="wordmark-period">.</span></span>
      </a>
      <div class="header-right">
        <span class="header-note">A SPECIAL DELIVERY, JUST FOR YOU</span>
        <button class="motion-toggle" type="button" aria-pressed="${motionEnabled}"></button>
      </div>
    </header>
    <main id="main" tabindex="-1"></main>
    <footer class="site-footer">
      <span>A little code. A lot of courage.</span>
      <span class="footer-center">${icon('heart')} <span>made for one person</span></span>
      <span class="footer-chapter">01 <span>/</span> THE NOTE</span>
    </footer>
  </div>
  <div class="confetti" aria-hidden="true"></div>
  ${receiptFromUrlValue ? '' : `<div class="cover">
    <span class="cover-mark" aria-hidden="true">${doodleHeart}</span>
    <span class="cover-eyebrow">A LITTLE NOTE BEFORE WE START</span>
    <p class="cover-title">the beginning<br><em>of us.</em></p>
    <label class="cover-field" for="visitor-name">
      <span>Your name</span>
      <input id="visitor-name" name="name" type="text" maxlength="40" autocomplete="given-name" placeholder="type it here">
    </label>
    <span class="cover-hint">Turn your sound up. This one comes with a song.</span>
    <button class="cover-cta" type="button">Tap to begin ${icon('heart')}</button>
  </div>`}
`;
const main = document.querySelector('#main');
const motionToggle = document.querySelector('.motion-toggle');
const cover = document.querySelector('.cover');
const coverName = document.querySelector('#visitor-name');
let visitorName = '';
let visitorReceipt = '';

function updateMotion() {
  document.documentElement.dataset.motion = motionEnabled ? 'on' : 'off';
  motionToggle.setAttribute('aria-pressed', String(motionEnabled));
  motionToggle.innerHTML = `${icon(motionEnabled ? 'pause' : 'play')}<span>Motion ${motionEnabled ? 'on' : 'off'}</span>`;
  if (!motionEnabled) {
    settleNo();
    activeAnimations.forEach((animation) => animation.finish());
    clearTimeout(burstTimer);
    document.querySelector('.confetti').replaceChildren();
  }
}

function updateChapter(number, label) {
  document.querySelector('.footer-chapter').innerHTML = `${number} <span>/</span> ${label}`;
}

function showIntro({ focus = false } = {}) {
  currentView = 'intro';
  opening = false;
  clearTimeout(burstTimer);
  document.querySelector('.confetti').replaceChildren();
  updateChapter('01', 'THE NOTE');
  main.className = 'intro-main';
  main.innerHTML = `
    <section class="intro-copy" aria-labelledby="intro-title">
      <p class="eyebrow"><span></span> SOMETHING I'VE BEEN MEANING TO ASK</p>
      <h1 id="intro-title">I have a little<br><em>question</em><br>for you<span class="title-period">.</span></h1>
      <p class="intro-description">Some things deserve more than a text.<br>So, I made you this.</p>
      <div class="intro-postscript">A tiny website. A slightly nervous person.</div>
    </section>
    <section class="envelope-scene" aria-label="Your personal letter">
      <div class="delivery-stamp" aria-hidden="true"><span>HANDLE WITH</span>${icon('heart')}<span>A LITTLE LOVE</span></div>
      <div class="envelope-art">
        <div class="envelope-paper" aria-hidden="true"><span>To ${escapeHtml(invitation.recipientName || 'my favorite notification')},</span><span class="paper-line"></span><span class="paper-line short"></span>${icon('heart')}</div>
        <button class="envelope" type="button" aria-label="Open the envelope — for you, obviously.">
          <span class="envelope-back"></span>
          <span class="envelope-fold-left"></span>
          <span class="envelope-fold-right"></span>
          <span class="envelope-fold-bottom"></span>
          <span class="envelope-flap"></span>
          <span class="wax-seal">${icon('heart')}</span>
          <span class="envelope-address" aria-hidden="true">for you, obviously.</span>
          <span class="envelope-mini-heart" aria-hidden="true">${icon('heart')}</span>
        </button>
      </div>
      <div class="open-note-hint" aria-hidden="true"><span>go on, open it</span>${handArrow}</div>
      <button type="button" class="open-note text-button">Open your note ${icon('arrow')}</button>
      <p class="envelope-caption">SEALED WITH A DEEP BREATH</p>
      <div class="scene-heart" aria-hidden="true">${doodleHeart}</div>
    </section>
    <p class="intro-bottom-note">No grand speech. Just an honest question.</p>
  `;
  main.querySelector('.envelope').addEventListener('click', openNote);
  main.querySelector('.open-note').addEventListener('click', openNote);
  if (focus) main.querySelector('.envelope').focus({ preventScroll: true });
}

async function openNote() {
  if (opening) return;
  opening = true;
  main.querySelectorAll('button').forEach((button) => { button.disabled = true; });
  if (motionEnabled) {
    main.querySelector('.envelope-art').classList.add('is-opening');
    activeAnimations = [
      main.querySelector('.wax-seal').animate([
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(1.2)' },
      ], { duration: 260, fill: 'forwards', easing: 'ease-out' }),
      main.querySelector('.envelope-flap').animate([
        { transform: 'rotateX(0deg)' }, { transform: 'rotateX(180deg)' },
      ], { delay: 160, duration: 500, fill: 'forwards', easing: 'cubic-bezier(.2,.7,.2,1)' }),
      main.querySelector('.envelope-paper').animate([
        { transform: 'translateY(0)', opacity: 1 },
        { transform: 'translateY(-95px)', opacity: 1, offset: 0.75 },
        { transform: 'translateY(-115px)', opacity: 0 },
      ], { delay: 430, duration: 600, fill: 'forwards', easing: 'cubic-bezier(.2,.7,.2,1)' }),
    ];
    await Promise.all(activeAnimations.map((animation) => animation.finished));
    activeAnimations = [];
  }
  showQuestion();
}

function showQuestion() {
  currentView = 'question';
  noDodges = 0;
  noKeyboardMode = false;
  updateChapter('02', 'THE QUESTION');
  main.className = 'letter-main';
  main.innerHTML = `
    <button type="button" class="back-button text-button">${icon('back')} Back to the envelope</button>
    <section class="letter-sheet" aria-labelledby="question-title">
      <div class="letter-topline"><span>A NOTE FROM ${escapeHtml(invitation.senderName ? invitation.senderName.toUpperCase() : 'ME TO YOU')}</span>${icon('heart')}</div>
      <p class="salutation">Hey ${escapeHtml(visitorName || invitation.recipientName || 'you')},</p>
      <p class="letter-message">${escapeHtml(invitation.message)}</p>
      <h1 id="question-title" tabindex="-1">${escapeHtml(invitation.question)}</h1>
      <p class="question-postscript">Not just a date. The start of our little story.</p>
      <div class="answer-actions">
        <button type="button" class="primary-button accept-button">YES ${icon('heart')}</button>
        <div class="no-playground"><button type="button" class="decline-button" aria-describedby="no-pressure">NO</button></div>
      </div>
      <p class="no-pressure" id="no-pressure" aria-live="polite">${motionEnabled ? 'The No button is a little shy. Both answers are okay.' : 'No pressure. A real yes is the only kind I want.'}</p>
      <p class="letter-signoff">${invitation.senderName ? `Yours, ${escapeHtml(invitation.senderName)}` : 'With a little courage, me.'}</p>
    </section>
    <div class="letter-margin-note" aria-hidden="true">okay, here goes nothing.${doodleHeart}</div>
  `;
  main.querySelector('.back-button').addEventListener('click', () => showIntro({ focus: true }));
  main.querySelector('.accept-button').addEventListener('click', () => {
    reportAnswer('yes', visitorName);
    visitorReceipt = buildReceipt('yes');
    showAccepted();
  });
  const noButton = main.querySelector('.decline-button');
  let touchDodged = false;
  noButton.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') dodgeNo();
  });
  noButton.addEventListener('pointerdown', (event) => {
    touchDodged = false;
    if (event.pointerType !== 'mouse' && dodgeNo()) {
      touchDodged = true;
      event.preventDefault();
    }
  });
  noButton.addEventListener('click', (event) => {
    if (touchDodged && event.detail > 0) {
      touchDodged = false;
      return;
    }
    reportAnswer('no', visitorName);
    visitorReceipt = buildReceipt('no');
    showDeclined();
  });
  focusHeading();
}

function dodgeNo() {
  if (!motionEnabled || noKeyboardMode || noDodges >= 3) return false;
  const button = main.querySelector('.decline-button');
  const arena = button.parentElement.getBoundingClientRect();
  const current = button.getBoundingClientRect();
  const insetX = current.width / 2 + 8;
  const insetY = current.height / 2 + 8;
  const minY = Math.max(insetY, insetY - arena.top);
  const maxY = Math.min(arena.height - insetY, window.innerHeight - arena.top - insetY);
  if (maxY < minY) return false;
  const positions = [
    [insetX, minY], [arena.width - insetX, maxY],
    [arena.width - insetX, minY], [insetX, maxY],
  ];
  const distance = ([x, y]) => Math.hypot(arena.left + x - current.left - current.width / 2, arena.top + y - current.top - current.height / 2);
  const [left, top] = positions.reduce((furthest, position) => distance(position) > distance(furthest) ? position : furthest);
  if (distance([left, top]) < 1) return false;
  noDodges += 1;
  button.style.left = `clamp(${insetX}px, ${left}px, calc(100% - ${insetX}px))`;
  button.style.top = `${top}px`;
  main.querySelector('.no-pressure').textContent = noDodges === 3
    ? 'Okay, I’ll stop teasing. Your answer is yours.'
    : 'A little shy, that’s all. You can still say no.';
  return true;
}

function settleNo() {
  const button = main.querySelector('.decline-button');
  if (!button) return;
  button.style.left = '50%';
  button.style.top = '50%';
  main.querySelector('.no-pressure').textContent = 'No pressure. A real yes is the only kind I want.';
}

function focusHeading() {
  main.querySelector('h1').focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function showAccepted() {
  currentView = 'accepted';
  updateChapter('03', 'THE NEXT CHAPTER');
  main.className = 'result-main';
  main.innerHTML = `
    <section class="result-content" aria-labelledby="result-title">
      <div class="result-heart" aria-hidden="true">${doodleHeart}</div>
      <p class="eyebrow">I WAS REALLY HOPING YOU'D SAY THAT</p>
      <h1 id="result-title" tabindex="-1">Well, you just<br><em>made my day.</em></h1>
      <p class="result-description">The butterflies were worth it.</p>
      <div class="promise-note">
        <span>MY PROMISE TO YOU</span>
        <p>${escapeHtml(invitation.promise)}</p>
        <div class="promise-signature">You + me. ${icon('heart')}</div>
      </div>
      ${receiptActions()}
      <button type="button" class="text-button rethink-button">${icon('back')} Back to the question</button>
    </section>
  `;
  wireReceiptActions();
  main.querySelector('.rethink-button').addEventListener('click', () => {
    clearTimeout(burstTimer);
    document.querySelector('.confetti').replaceChildren();
    showQuestion();
  });
  focusHeading();
  if (motionEnabled) celebrate();
}

function showDeclined() {
  currentView = 'declined';
  updateChapter('03', 'ALL GOOD');
  main.className = 'result-main';
  main.innerHTML = `
    <section class="result-content declined-content" aria-labelledby="result-title">
      <div class="pressed-flower" aria-hidden="true"><svg viewBox="0 0 110 150" fill="none"><path d="M55 144V64m0 48c-22 2-35-11-35-23 17-1 31 7 35 23Zm0-13c19 0 32-13 31-24-17 0-27 9-31 24Z" stroke="currentColor" stroke-width="2"/><path d="M55 29C34-1 18 24 34 43 1 43 13 74 39 65c-5 30 28 31 29 3 27 8 34-21 9-25 17-22-9-37-22-14Z" fill="var(--rose-pale)" stroke="var(--accent)" stroke-width="1.5"/><circle cx="55" cy="49" r="10" fill="var(--accent)"/></svg></div>
      <p class="eyebrow">NO AWKWARDNESS, PROMISE</p>
      <h1 id="result-title" tabindex="-1">That's completely<br><em>okay.</em></h1>
      <p class="result-description">I'm glad I asked. Thanks for being honest with me.<br>No pressure, and no hard feelings.<br>Just a little note, and a smile.</p>
      ${receiptActions()}
      <button type="button" class="text-button restart-button">${icon('back')} Back to the note</button>
    </section>
  `;
  wireReceiptActions();
  main.querySelector('.restart-button').addEventListener('click', () => showIntro({ focus: true }));
  focusHeading();
}

function receiptActions() {
  return `
    <div class="receipt-actions">
      <button type="button" class="text-button receipt-view">${icon('link')} Your receipt</button>
      <button type="button" class="text-button receipt-copy">Copy link</button>
    </div>
    <form class="receipt-mail" novalidate>
      <label for="receipt-email">Or have it mailed to you</label>
      <div class="receipt-mail-row">
        <input id="receipt-email" name="email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com">
        <button type="submit" class="text-button receipt-send">Send</button>
      </div>
      <p class="receipt-status" role="status" aria-live="polite"></p>
    </form>
  `;
}

function wireReceiptActions() {
  main.querySelector('.receipt-view')?.addEventListener('click', () => {
    if (visitorAnswer) showReceipt(visitorAnswer);
  });
  const copy = main.querySelector('.receipt-copy');
  copy?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(visitorReceipt);
      copy.innerHTML = `${icon('check')} Link copied`;
    } catch {
      copy.textContent = 'Copy failed — open your receipt and save the address';
    }
  });
  wireReceiptMail();
}

function wireReceiptMail() {
  const form = main.querySelector('.receipt-mail');
  if (!form || !visitorAnswer) return;
  const input = form.querySelector('input');
  const send = form.querySelector('.receipt-send');
  const status = form.querySelector('.receipt-status');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      status.textContent = 'That email looks a little off.';
      input.focus();
      return;
    }
    send.disabled = true;
    status.textContent = 'Sending…';
    try {
      const response = await fetch('/api/receipt', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, name: visitorAnswer.name, answer: visitorAnswer.answer }),
      });
      if (response.ok) {
        status.textContent = `On its way to ${email}.`;
        input.disabled = true;
        send.textContent = 'Sent';
        return;
      }
      status.textContent = response.status === 503
        ? 'Mail is not switched on yet — your receipt link still works.'
        : 'That did not go through. Your receipt link still works.';
    } catch {
      status.textContent = 'That did not go through. Your receipt link still works.';
    }
    send.disabled = false;
  });
}

function showReceipt(receipt) {
  currentView = 'receipt';
  clearTimeout(burstTimer);
  document.querySelector('.confetti')?.replaceChildren();
  updateChapter('03', 'YOUR RECEIPT');
  main.className = 'result-main';
  const when = receipt.at
    ? new Date(receipt.at).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' })
    : '';
  const said = receipt.answer === 'yes' ? 'Yes' : 'No';
  main.innerHTML = `
    <section class="result-content receipt-content" aria-labelledby="result-title">
      <div class="result-heart" aria-hidden="true">${doodleHeart}</div>
      <p class="eyebrow">YOUR RECEIPT</p>
      <h1 id="result-title" tabindex="-1">You said<br><em>${said.toLowerCase()}.</em></h1>
      <dl class="receipt-details">
        ${receipt.name ? `<div><dt>Name</dt><dd>${escapeHtml(receipt.name)}</dd></div>` : ''}
        <div><dt>Answer</dt><dd>${said}</dd></div>
        ${when ? `<div><dt>Kept</dt><dd>${escapeHtml(when)}</dd></div>` : ''}
      </dl>
      <p class="result-description">This page lives in that link. Bookmark it,<br>and it stays exactly like this.</p>
      <button type="button" class="text-button restart-button">${icon('back')} Back to the note</button>
    </section>
  `;
  main.querySelector('.restart-button').addEventListener('click', () => {
    window.history.replaceState(null, '', window.location.pathname);
    showIntro({ focus: true });
  });
  document.querySelector('.site-shell').removeAttribute('inert');
  document.querySelector('.skip-link')?.removeAttribute('inert');
  focusHeading();
}

function celebrate() {
  const container = document.querySelector('.confetti');
  container.replaceChildren();
  for (let index = 0; index < 44; index += 1) {
    const piece = document.createElement('span');
    piece.className = `confetti-piece ${index % 4 === 0 ? 'confetti-heart' : ''}`;
    piece.style.setProperty('--x', `${Math.random() * 100}%`);
    piece.style.setProperty('--drift', `${Math.random() * 240 - 120}px`);
    piece.style.setProperty('--rotation', `${Math.random() * 720 - 360}deg`);
    piece.style.setProperty('--delay', `${Math.random() * 0.65}s`);
    piece.style.setProperty('--duration', `${2.5 + Math.random() * 1.5}s`);
    piece.style.setProperty('--confetti-color', ['var(--accent)', 'var(--rose)', 'var(--gold)', 'var(--sage)'][index % 4]);
    container.append(piece);
  }
  clearTimeout(burstTimer);
  burstTimer = window.setTimeout(() => container.replaceChildren(), 4800);
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Tab' && currentView === 'question') {
    noKeyboardMode = true;
    settleNo();
  }
});

motionToggle.addEventListener('click', () => {
  motionEnabled = !motionEnabled;
  updateMotion();
});
motionPreference.addEventListener('change', (event) => {
  motionEnabled = !event.matches;
  updateMotion();
});
document.querySelector('.wordmark').addEventListener('click', (event) => {
  event.preventDefault();
  if (opening && currentView === 'intro') return;
  showIntro({ focus: true });
});

function dismissCover({ keyboard = false } = {}) {
  if (!coverOpen) return;
  coverOpen = false;
  visitorName = coverName.value.replace(/\s+/g, ' ').trim().slice(0, 40);
  startIntroAudio();
  cover.inert = true;
  cover.classList.add('is-dismissed');
  document.querySelector('.site-shell').removeAttribute('inert');
  document.querySelector('.skip-link')?.removeAttribute('inert');
  if (keyboard) main.querySelector('.envelope').focus({ preventScroll: true });
  else document.activeElement?.blur();
  window.setTimeout(() => cover.remove(), 520);
}

if (receiptFromUrlValue) {
  showReceipt(receiptFromUrlValue);
} else {
  cover.querySelector('.cover-cta').addEventListener('click', (event) => {
    dismissCover({ keyboard: event.detail === 0 });
  });
  coverName.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    dismissCover({ keyboard: true });
  });
  document.querySelector('.skip-link').setAttribute('inert', '');
  coverName.focus({ preventScroll: true });
  showIntro();
}

updateMotion();
