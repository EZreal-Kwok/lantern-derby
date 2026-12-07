// Lantern Derby — game loop and state machine.
// Wires input, AI, physics and rendering together; owns the phases
// (title, kickoff, play, goal celebration, full time) and the clock.

import { MATCH_SECONDS, VIEW_H, VIEW_W } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { autoSwitchControl, updateAI } from './ai.js';
import { passBall, shootBall, stepPlay } from './physics.js';
import { draw } from './render.js';
import { applyShot } from './shots.js';
import {
  createMatch,
  setPhase,
  startKickoff,
  updateParticles,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shotName = params.get('shot');
const match = createMatch(seed);
match.audio = createAudio();
const input = createInput(canvas);

let paused = false;
let lastTime = performance.now();

// Screenshot states are set up once, before the first frame.
if (shotName) {
  applyShot(match, shotName);
  // Freeze the celebration / title so the capture is stable.
  if (shotName === 'goal' || shotName === 'end' || shotName === 'start') {
    match.frozen = true;
  }
} else {
  autoSwitchControl(match);
}

function kickoffOrRestart() {
  if (match.phase === 'title') {
    match.audio.unlock();
    startKickoff(match, 0);
    autoSwitchControl(match);
  } else if (match.phase === 'fulltime') {
    match.score = [0, 0];
    match.stats = { shots: [0, 0], passes: [0, 0], saves: [0, 0] };
    match.clock = MATCH_SECONDS;
    startKickoff(match, 0);
    autoSwitchControl(match);
  }
}

function handlePressed(codes) {
  for (const code of codes) {
    if (code === 'Enter' || code === 'Space') {
      if (match.phase === 'title' || match.phase === 'fulltime') {
        kickoffOrRestart();
        continue;
      }
    }
    if (code === 'KeyP') {
      if (match.phase === 'play' || match.phase === 'kickoff') paused = !paused;
    }
    if (code === 'KeyR') {
      if (match.phase === 'fulltime') kickoffOrRestart();
    }
    if (code === 'Space' && match.phase === 'play') {
      const carrier = match.ball.owner;
      if (carrier && carrier.team === 0 && carrier.controlled) {
        // Shoot at the goal; aim follows the mouse's height.
        shootBall(match, carrier, input.mouse.y);
      }
    }
  }
}

function handleClicks() {
  let click;
  while ((click = input.consumePassClick())) {
    match.audio.unlock();
    if (match.phase === 'title' || match.phase === 'fulltime') {
      kickoffOrRestart();
      continue;
    }
    if (match.phase !== 'play') continue;
    const carrier = match.ball.owner;
    if (carrier && carrier.team === 0 && carrier.controlled) {
      passBall(match, carrier, click.x, click.y);
    }
  }
  while ((click = input.consumeShootClick())) {
    match.audio.unlock();
    if (match.phase !== 'play') continue;
    const carrier = match.ball.owner;
    if (carrier && carrier.team === 0 && carrier.controlled) {
      shootBall(match, carrier, click.y);
    }
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;

  handlePressed(input.consumePressed());
  handleClicks();

  if (!paused && !match.frozen) {
    match.phaseT += dt;
    if (match.phase === 'kickoff') {
      // Players hold their kickoff shape for the countdown.
      if (match.phaseT >= 1.4) {
        setPhase(match, 'play');
        match.audio.whistle(1);
      }
    } else if (match.phase === 'play') {
      const move = input.moveVector();
      const sprinting = input.isSprinting();
      updateAI(match, dt);
      stepPlay(match, dt, move, sprinting);
      autoSwitchControl(match);
      match.audio.setCrowd(0.2 + Math.min(0.6, Math.abs(match.ball.vx) / 900));
    } else if (match.phase === 'goal') {
      updateParticles(match, dt);
      if (match.phaseT >= 3.0) {
        // The conceding team kicks off.
        startKickoff(match, 1 - match.lastScorer);
        autoSwitchControl(match);
      }
    } else if (match.phase === 'title' || match.phase === 'fulltime') {
      // Players hold their places on the title and full-time screens.
      updateParticles(match, dt);
    }
    if (match.phase !== 'goal') updateParticles(match, dt);
  }

  draw(ctx, match, time, paused);
  requestAnimationFrame(tick);
}

// Expose the match for debugging and for the screenshot harness.
window.__lanternDerby = match;

requestAnimationFrame(tick);
