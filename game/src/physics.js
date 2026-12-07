// Lantern Derby — physics: running, dribbling, passing, shooting,
// tackling, bouncing off the boards, and goals.
// The ball has a z axis: shots rise, and a shot over the bar is no goal.

import {
  BALL_FRICTION,
  BALL_MAX_SPEED,
  BALL_RADIUS,
  CROSSBAR_Z,
  GOAL_DEPTH,
  GOAL_MOUTH,
  GRAVITY_Z,
  PASS_SPEED,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_ACCEL,
  PLAYER_MAX_SPEED,
  PLAYER_RADIUS,
  PLAYER_SPRINT_SPEED,
  POSSESSION_RADIUS,
  SHOT_RISE,
  SHOT_SPEED,
  SPRINT_DRAIN,
  SPRINT_REGEN,
  TACKLE_RADIUS,
} from './config.js';
import {
  attackGoalX,
  celebrateGoal,
  endMatch,
  giveBall,
  looseBall,
  spawnGrassKick,
} from './world.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function movePlayer(match, p, dt, mx, my, sprinting) {
  // Acceleration toward the wanted direction, capped at the player's speed.
  const top = sprinting && p.stamina > 1 ? PLAYER_SPRINT_SPEED : PLAYER_MAX_SPEED;
  p.vx += mx * PLAYER_ACCEL * dt;
  p.vy += my * PLAYER_ACCEL * dt;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > top) {
    p.vx = (p.vx / speed) * top;
    p.vy = (p.vy / speed) * top;
  }
  // Friction when no input: players stop quickly.
  if (mx === 0 && my === 0) {
    p.vx *= Math.max(0, 1 - 8 * dt);
    p.vy *= Math.max(0, 1 - 8 * dt);
  }
  p.x = clamp(p.x + p.vx * dt, PITCH.x - 6, PITCH.x + PITCH.w + 6);
  p.y = clamp(p.y + p.vy * dt, PITCH.y - 6, PITCH.y + PITCH.h + 6);
  if (speed > 20) {
    p.face = p.vx >= 0 ? 1 : -1;
    p.faceY = clamp(p.vy / Math.max(speed, 1), -1, 1);
  }
  // Sprinting drains stamina; everything else recovers it.
  if (sprinting && speed > 120) p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
  else p.stamina = Math.min(100, p.stamina + SPRINT_REGEN * dt);
  if (p.kickCooldown > 0) p.kickCooldown -= dt;
  if (p.stealCooldown > 0) p.stealCooldown -= dt;
  if (p.diveT > 0) p.diveT -= dt;
  // Short movement trail, for the renderer's motion smear.
  p.trail.push({ x: p.x, y: p.y });
  if (p.trail.length > 6) p.trail.shift();
}

export function stepPlayers(match, dt, userMove, sprinting) {
  for (const p of match.players) {
    if (p.controlled) {
      movePlayer(match, p, dt, userMove.x, userMove.y, sprinting);
    } else {
      // AI players steer toward their target with a simple seek.
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const mx = dist > 4 ? dx / dist : 0;
      const my = dist > 4 ? dy / dist : 0;
      const sprint = dist > 140 && p.role !== 'GK';
      movePlayer(match, p, dt, mx, my, sprint);
    }
  }
  // Players are solid: push overlapping pairs apart.
  const all = match.players;
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER_RADIUS * 2 - 2;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function ballInMouth(ball) {
  return Math.abs(ball.y - PITCH_CY) < GOAL_MOUTH / 2;
}

export function stepBall(match, dt) {
  const ball = match.ball;
  if (ball.owner) {
    // Dribble: the ball rides just ahead of its owner.
    const p = ball.owner;
    const ahead = PLAYER_RADIUS + BALL_RADIUS + 3;
    const targetX = p.x + p.face * ahead;
    const targetY = p.y + p.faceY * ahead;
    ball.x += (targetX - ball.x) * Math.min(1, 18 * dt);
    ball.y += (targetY - ball.y) * Math.min(1, 18 * dt);
    ball.z = 0;
    ball.vx = p.vx;
    ball.vy = p.vy;
    return;
  }
  ball.looseT += dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= GRAVITY_Z * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) {
    ball.vx = (ball.vx / speed) * BALL_MAX_SPEED;
    ball.vy = (ball.vy / speed) * BALL_MAX_SPEED;
  }
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 8) ball.trail.shift();

  // Goal or boards, on the left and right ends.
  if (ball.x - BALL_RADIUS < PITCH.x) {
    if (ballInMouth(ball) && ball.z < CROSSBAR_Z) return 'goal-left';
    if (ballInMouth(ball) && ball.z >= CROSSBAR_Z) {
      // Over the bar: off the crossbar, back into play.
      ball.x = PITCH.x + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.6;
      ball.vz = -Math.abs(ball.vz) * 0.4;
      match.audio?.bounce();
      return null;
    }
    ball.x = PITCH.x + BALL_RADIUS;
    ball.vx = Math.abs(ball.vx) * 0.72;
    match.audio?.bounce();
  } else if (ball.x + BALL_RADIUS > PITCH.x + PITCH.w) {
    if (ballInMouth(ball) && ball.z < CROSSBAR_Z) return 'goal-right';
    if (ballInMouth(ball) && ball.z >= CROSSBAR_Z) {
      ball.x = PITCH.x + PITCH.w - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.6;
      ball.vz = -Math.abs(ball.vz) * 0.4;
      match.audio?.bounce();
      return null;
    }
    ball.x = PITCH.x + PITCH.w - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx) * 0.72;
    match.audio?.bounce();
  }
  // Touchlines: the boards keep the ball in play.
  if (ball.y - BALL_RADIUS < PITCH.y) {
    ball.y = PITCH.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.72;
    match.audio?.bounce();
  } else if (ball.y + BALL_RADIUS > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.72;
    match.audio?.bounce();
  }
  return null;
}

// A loose ball is picked up by the nearest player in range, unless a
// pass is already homing to its target.
export function stepPossession(match) {
  const ball = match.ball;
  if (ball.owner || ball.z > 18 || ball.looseT < 0.08) return;
  let best = null;
  let bestDist = POSSESSION_RADIUS;
  for (const p of match.players) {
    if (p.stealCooldown > 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    const want = ball.passTarget === p ? d * 0.55 : d; // passes favour their target
    if (want < bestDist) {
      bestDist = want;
      best = p;
    }
  }
  if (best) giveBall(match, best);
}

// Tackles: an opponent close to the carrier, off cooldown, wins the ball.
export function stepTackles(match) {
  const ball = match.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const p of match.players) {
    if (p.team === carrier.team || p.stealCooldown > 0) continue;
    const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
    if (d < TACKLE_RADIUS) {
      const carrierTired = carrier.stamina < 30;
      const winChance = carrierTired ? 0.75 : 0.4;
      if (match.rng() < winChance) {
        carrier.stealCooldown = 0.9;
        p.stealCooldown = 0.4;
        giveBall(match, p);
        spawnGrassKick(match, ball.x, ball.y);
        return;
      }
      p.stealCooldown = 0.7;
    }
  }
}

// A pass: kick the ball toward a teammate, leading their run.
export function passBall(match, from, targetX, targetY) {
  const ball = match.ball;
  const mates = match.players.filter((p) => p.team === from.team && p !== from);
  if (mates.length === 0) return false;
  // Best receiver: the one whose direction from the passer best matches
  // the aim, weighted toward nearer teammates.
  let best = null;
  let bestScore = -Infinity;
  const aimLen = Math.hypot(targetX - from.x, targetY - from.y) || 1;
  const aimX = (targetX - from.x) / aimLen;
  const aimY = (targetY - from.y) / aimLen;
  for (const m of mates) {
    const dx = m.x - from.x;
    const dy = m.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    const align = (dx / dist) * aimX + (dy / dist) * aimY;
    const score = align * 2 - dist / 700;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (!best) return false;
  // Lead the receiver: aim where they will be, not where they are.
  const dist = Math.hypot(best.x - from.x, best.y - from.y);
  const flight = dist / PASS_SPEED;
  const tx = best.x + best.vx * flight * 0.9;
  const ty = best.y + best.vy * flight * 0.9;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = Math.min(PASS_SPEED, 300 + dist * 0.55);
  looseBall(match, (dx / len) * speed, (dy / len) * speed, 0);
  ball.passTarget = best;
  from.kickCooldown = 0.25;
  match.stats.passes[from.team] += 1;
  match.audio?.kick(0.45);
  spawnGrassKick(match, ball.x, ball.y);
  return true;
}

// A shot: hard, rising, aimed at the goal mouth. Aim follows the mouse's
// height on the goal line when the shooter can see it.
export function shootBall(match, from, aimY = null) {
  const ball = match.ball;
  const goalX = attackGoalX(from.team);
  const mouth = GOAL_MOUTH / 2 - 14;
  const targetY = aimY === null
    ? PITCH_CY + (match.rng() - 0.5) * mouth
    : Math.max(PITCH_CY - mouth, Math.min(PITCH_CY + mouth, aimY));
  const dx = goalX - ball.x;
  const dy = targetY - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  const dist = Math.hypot(goalX - from.x, PITCH_CY - from.y);
  const power = Math.max(0.55, Math.min(1, 1.25 - dist / 900));
  looseBall(
    match,
    (dx / len) * SHOT_SPEED * (0.9 + power * 0.25),
    (dy / len) * SHOT_SPEED * (0.9 + power * 0.25),
    SHOT_RISE * power,
  );
  from.kickCooldown = 0.35;
  match.stats.shots[from.team] += 1;
  match.audio?.kick(1);
  spawnGrassKick(match, ball.x, ball.y);
}

// One physics tick during play. Returns nothing; goals and the clock are
// handled by the caller through the goal event.
export function stepPlay(match, dt, userMove, sprinting) {
  stepPlayers(match, dt, userMove, sprinting);
  const goalEvent = stepBall(match, dt);
  if (goalEvent === 'goal-left') {
    celebrateGoal(match, 1); // Herons attack left, so a left goal is theirs
    return;
  }
  if (goalEvent === 'goal-right') {
    celebrateGoal(match, 0);
    return;
  }
  stepPossession(match);
  stepTackles(match);
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    endMatch(match);
  }
}

export { PITCH_CX, PITCH_CY, GOAL_DEPTH };
