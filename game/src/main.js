// main.js — boot the game, run the frame loop, and honour ?shot= staged
// states so the screenshots are real renders of this code, frozen mid-play.

import { VIEW_W, VIEW_H } from './config.js';
import { createGame, updateGame, renderGame } from './game.js';
import { createInput } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const input = createInput(canvas);
const game = createGame(canvas, input);
window.__paleSignalGame = game;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  applyShot(game, shot);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.frozen) {
    updateGame(game, dt);
  }
  renderGame(game);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
