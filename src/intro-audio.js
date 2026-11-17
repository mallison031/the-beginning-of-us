import { invitation } from './invitation.js';

const audio = document.createElement('audio');
audio.id = 'intro-audio';
audio.preload = 'auto';
audio.volume = 0.65;
audio.loop = true;
audio.hidden = true;

let ready = false;
let wanted = false;

export function startIntroAudio() {
  wanted = true;
  playIntro();
}

async function hasSource() {
  if (!invitation.introAudio.src) return false;
  try {
    const response = await fetch(invitation.introAudio.src, { method: 'HEAD' });
    return response.ok && (response.headers.get('content-type') || '').startsWith('audio');
  } catch {
    return false;
  }
}

function keepWithinClip() {
  if (!audio.paused && audio.currentTime >= invitation.introAudio.seconds) audio.currentTime = 0;
}

function playIntro() {
  if (!wanted || !ready || !audio.paused) return;
  audio.play().catch(() => {});
}

async function start() {
  if (!(await hasSource())) return;
  audio.src = invitation.introAudio.src;
  document.body.append(audio);
  ready = true;
  playIntro();
}

audio.addEventListener('timeupdate', keepWithinClip);
window.addEventListener('pagehide', () => audio.pause());

start();
