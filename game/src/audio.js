// audio.js — every sound in the game, synthesized live through WebAudio.
// No audio files, no network. Nothing plays until the player first presses
// a key, so the title screen stays silent until launch.

let ctx = null;
let muted = false;
let thrustNodes = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  } catch (_e) {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopThrustHum();
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  try {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch (_e) {
    // Sound is decoration; a failure here must never break the game.
  }
}

export function playScanPing() {
  tone(880, 0.5, 'sine', 0.07, 1760);
  tone(440, 0.35, 'triangle', 0.05, 880);
}

export function playDiscoveryChime() {
  tone(523.25, 0.28, 'sine', 0.09);
  setTimeout(() => tone(783.99, 0.4, 'sine', 0.09), 130);
  setTimeout(() => tone(1046.5, 0.6, 'sine', 0.08), 280);
}

export function playPickupBlip() {
  tone(1200, 0.09, 'square', 0.035, 1600);
}

export function playScrape() {
  tone(140, 0.22, 'sawtooth', 0.09, 70);
}

export function playDockClunk() {
  tone(220, 0.12, 'triangle', 0.1, 110);
  setTimeout(() => tone(330, 0.16, 'triangle', 0.07), 110);
}

export function playWinSting() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    setTimeout(() => tone(f, 0.55, 'sine', 0.09), i * 150));
}

export function playLoseSting() {
  [392, 311, 233].forEach((f, i) =>
    setTimeout(() => tone(f, 0.6, 'triangle', 0.09), i * 220));
}

export function startThrustHum() {
  if (!ctx || muted || thrustNodes) return;
  try {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, ctx.currentTime);
    g.gain.setValueAtTime(0.035, ctx.currentTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, ctx.currentTime);
    osc.connect(filter).connect(g).connect(ctx.destination);
    osc.start();
    thrustNodes = { osc, g };
  } catch (_e) {
    thrustNodes = null;
  }
}

export function stopThrustHum() {
  if (!thrustNodes) return;
  try {
    thrustNodes.g.gain.setValueAtTime(0.0001, ctx.currentTime);
    thrustNodes.osc.stop(ctx.currentTime + 0.08);
  } catch (_e) { /* ignore */ }
  thrustNodes = null;
}
