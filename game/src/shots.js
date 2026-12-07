// Lantern Derby — deterministic states for the screenshots.
// ?shot=start|play|goal|end (with ?seed=) sets the match up exactly, so
// the screenshots are real renders of the game's own code, repeatable.

import { MATCH_SECONDS, PITCH, PITCH_CX, PITCH_CY } from './config.js';
import {
  attackGoalX,
  celebrateGoal,
  endMatch,
  giveBall,
  resetPositions,
  setPhase,
  spawnConfetti,
  updateParticles,
} from './world.js';

function place(match, team, slot, x, y) {
  const p = match.players.find((q) => q.team === team && q.slot === slot);
  p.x = x;
  p.y = y;
  p.tx = x;
  p.ty = y;
  p.vx = 0;
  p.vy = 0;
  return p;
}

export function applyShot(match, name) {
  const ball = match.ball;
  if (name === 'start') {
    match.shotMode = 'start';
    resetPositions(match, 0);
    match.score = [0, 0];
    match.clock = MATCH_SECONDS;
    match.phase = 'title';
    match.phaseT = 0;
    match.banner = null;
    match.crowdExcite = 0.3;
    return;
  }

  if (name === 'play') {
    match.shotMode = 'play';
    match.score = [1, 0];
    match.stats.shots = [3, 1];
    match.stats.passes = [22, 15];
    match.clock = 72;
    match.phase = 'play';
    match.phaseT = 0;
    match.banner = null;
    match.crowdExcite = 0.55;
    // Foxes on the attack, Herons scrambling back.
    place(match, 0, 0, PITCH.x + 40, PITCH_CY);
    place(match, 0, 1, 480, 260);
    place(match, 0, 2, 470, 540);
    place(match, 0, 3, 760, 250);
    const striker = place(match, 0, 4, 820, 380);
    place(match, 1, 0, PITCH.x + PITCH.w - 42, PITCH_CY + 10);
    place(match, 1, 1, 900, 300);
    place(match, 1, 2, 890, 500);
    place(match, 1, 3, 700, 470);
    place(match, 1, 4, 640, 300);
    giveBall(match, striker);
    striker.face = 1;
    striker.faceY = 0.1;
    // The nearest Heron is closing in to press.
    const presser = match.players.find((p) => p.team === 1 && p.slot === 1);
    presser.tx = striker.x - 30;
    presser.ty = striker.y - 10;
    ball.x = striker.x + 20;
    ball.y = striker.y + 4;
    ball.trail = [
      { x: 780, y: 372, z: 0 },
      { x: 795, y: 376, z: 0 },
      { x: 810, y: 379, z: 0 },
    ];
    return;
  }

  if (name === 'goal') {
    match.shotMode = 'goal';
    match.score = [1, 1];
    match.stats.shots = [5, 3];
    match.stats.passes = [31, 24];
    match.clock = 47;
    match.crowdExcite = 1;
    // A Foxes shot has just beaten the keeper into the right-hand net.
    place(match, 0, 0, PITCH.x + 60, PITCH_CY);
    place(match, 0, 1, 620, 300);
    place(match, 0, 2, 600, 520);
    place(match, 0, 3, 980, 300);
    const scorer = place(match, 0, 4, 1060, 380);
    place(match, 1, 0, PITCH.x + PITCH.w - 30, PITCH_CY + 55);
    place(match, 1, 1, 1010, 300);
    place(match, 1, 2, 990, 500);
    place(match, 1, 3, 760, 460);
    place(match, 1, 4, 700, 330);
    ball.owner = null;
    ball.x = PITCH.x + PITCH.w - 12;
    ball.y = PITCH_CY - 18;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail = [
      { x: 940, y: 400, z: 6 },
      { x: 1010, y: 388, z: 2 },
      { x: 1080, y: 372, z: 0 },
    ];
    celebrateGoal(match, 0);
    match.phaseT = 0.7; // banner mid-flight, confetti still falling
    // Fresh confetti so the frame is full of it, pre-fallen half a second.
    spawnConfetti(match, attackGoalX(0));
    for (let i = 0; i < 30; i++) updateParticles(match, 1 / 60);
    match.crowdExcite = 1;
    return;
  }

  if (name === 'end') {
    match.shotMode = 'end';
    match.score = [3, 2];
    match.clock = 0;
    match.crowdExcite = 0.9;
    match.stats.shots = [11, 8];
    match.stats.passes = [64, 51];
    place(match, 0, 0, PITCH.x + 40, PITCH_CY);
    place(match, 0, 1, 480, 260);
    place(match, 0, 2, 470, 540);
    place(match, 0, 3, 760, 250);
    place(match, 0, 4, 820, 380);
    place(match, 1, 0, PITCH.x + PITCH.w - 42, PITCH_CY);
    place(match, 1, 1, 900, 300);
    place(match, 1, 2, 890, 500);
    place(match, 1, 3, 700, 470);
    place(match, 1, 4, 640, 300);
    ball.owner = null;
    ball.x = PITCH_CX;
    ball.y = PITCH_CY;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    endMatch(match);
    match.phaseT = 1.2;
    return;
  }
}
