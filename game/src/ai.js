// Lantern Derby — the other nine players' brains.
// Teammates support the attack, opponents press and mark, goalkeepers
// hold their line and dive at shots. Decisions refresh a few times a
// second; movement between them is continuous steering.

import {
  AI_DECISION_SECONDS,
  GOAL_MOUTH,
  PITCH,
  PITCH_CX,
  PITCH_CY,
} from './config.js';
import { attackGoalX, goalLineX } from './world.js';
import { passBall, shootBall } from './physics.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// Where a player should stand when their team is attacking: their home
// spot pushed up the pitch toward the ball.
function attackingSpot(p, ball) {
  const team = p.team;
  const dir = team === 0 ? 1 : -1;
  const push = team === 0
    ? (ball.x - PITCH.x) / PITCH.w
    : (PITCH.x + PITCH.w - ball.x) / PITCH.w;
  const x = p.hx + dir * push * 190;
  const y = p.hy + (ball.y - PITCH_CY) * 0.28;
  return { x: clamp(x, PITCH.x + 20, PITCH.x + PITCH.w - 20), y: clamp(y, PITCH.y + 20, PITCH.y + PITCH.h - 20) };
}

// Where a player should stand when defending: goal-side of their home spot.
function defendingSpot(p, ball) {
  const team = p.team;
  const dir = team === 0 ? 1 : -1;
  const x = p.hx - dir * 70 + (ball.x - PITCH_CX) * 0.12;
  const y = p.hy + (ball.y - PITCH_CY) * 0.3;
  return { x: clamp(x, PITCH.x + 20, PITCH.x + PITCH.w - 20), y: clamp(y, PITCH.y + 20, PITCH.y + PITCH.h - 20) };
}

function nearestOutfield(match, team, x, y, exclude = null) {
  let best = null;
  let bestD = Infinity;
  for (const p of match.players) {
    if (p.team !== team || p.role === 'GK' || p === exclude) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function decideGoalkeeper(match, gk, dt) {
  const ball = match.ball;
  const lineX = goalLineX(gk.team);
  const dir = gk.team === 0 ? 1 : -1; // stand just off the line, inside the pitch
  const baseX = lineX + dir * 26;
  // Hold the line between the ball and the centre of the goal.
  let tx = baseX;
  let ty = clamp(PITCH_CY + (ball.y - PITCH_CY) * 0.55, PITCH_CY - GOAL_MOUTH / 2, PITCH_CY + GOAL_MOUTH / 2);
  // A fast ball heading for the goal: dive at where it will cross the line.
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const comingAtMe = (gk.team === 0 && ball.vx < -160) || (gk.team === 1 && ball.vx > 160);
  if (!ball.owner && ballSpeed > 260 && comingAtMe && ball.z < 40) {
    const timeToLine = Math.abs((lineX - ball.x) / (ball.vx || 1));
    if (timeToLine < 0.7) {
      const crossY = ball.y + ball.vy * timeToLine;
      if (Math.abs(crossY - PITCH_CY) < GOAL_MOUTH / 2 + 60) {
        tx = lineX + dir * 8;
        ty = clamp(crossY, PITCH_CY - GOAL_MOUTH / 2 - 20, PITCH_CY + GOAL_MOUTH / 2 + 20);
        gk.diveT = 0.45;
      }
    }
  }
  // After a dive, hold the line again.
  if (gk.diveT > 0) {
    gk.tx = tx;
    gk.ty = ty;
    return;
  }
  // Shuffle with the ball, but never stray far from the line.
  gk.tx = tx;
  gk.ty = ty;
}

function decideCarrier(match, carrier) {
  const ball = match.ball;
  const goalX = attackGoalX(carrier.team);
  const goalDist = dist(carrier.x, carrier.y, goalX, PITCH_CY);
  const nearestFoe = nearestOutfield(match, 1 - carrier.team, carrier.x, carrier.y);
  const pressure = nearestFoe ? dist(carrier.x, carrier.y, nearestFoe.x, nearestFoe.y) : 999;

  // Shoot when close with a lane.
  if (goalDist < 330 && carrier.kickCooldown <= 0) {
    shootBall(match, carrier, null);
    return;
  }
  // Pass when pressed and a teammate is open.
  if (pressure < 60 && carrier.kickCooldown <= 0 && match.rng() < 0.65) {
    const mates = match.players.filter((p) => p.team === carrier.team && p !== carrier);
    const open = mates
      .map((m) => ({
        m,
        foe: nearestOutfield(match, 1 - carrier.team, m.x, m.y),
      }))
      .filter(({ m, foe }) => !foe || dist(m.x, m.y, foe.x, foe.y) > 70)
      .sort((a, b) => b.m.x * (carrier.team === 0 ? 1 : -1) - a.m.x * (carrier.team === 0 ? 1 : -1));
    if (open.length > 0) {
      const target = open[0].m;
      passBall(match, carrier, target.x, target.y);
      return;
    }
  }
  // Otherwise dribble at the goal, steering around the nearest defender.
  let tx = goalX;
  let ty = PITCH_CY + (carrier.y > PITCH_CY ? -40 : 40);
  if (nearestFoe && pressure < 90) {
    // Sidestep: run past on the side away from the defender.
    ty = carrier.y + (carrier.y < nearestFoe.y ? -70 : 70);
    ty = clamp(ty, PITCH.y + 30, PITCH.y + PITCH.h - 30);
  }
  carrier.tx = tx;
  carrier.ty = clamp(ty, PITCH.y + 30, PITCH.y + PITCH.h - 30);
}

// One AI tick for a single non-controlled player.
function decidePlayer(match, p) {
  const ball = match.ball;
  if (p.role === 'GK') {
    if (ball.owner === p) {
      // A keeper who catches the ball holds it briefly, then distributes
      // to the most open teammate instead of standing on it.
      p.gkHold = (p.gkHold ?? 0) + 1;
      if (p.gkHold >= 3 && p.kickCooldown <= 0) {
        const mates = match.players
          .filter((q) => q.team === p.team && q.role !== 'GK')
          .map((q) => ({
            q,
            foe: nearestOutfield(match, 1 - p.team, q.x, q.y),
          }))
          .sort((a, b) => {
            const spaceA = a.foe ? dist(a.q.x, a.q.y, a.foe.x, a.foe.y) : 999;
            const spaceB = b.foe ? dist(b.q.x, b.q.y, b.foe.x, b.foe.y) : 999;
            return spaceB - spaceA;
          });
        if (mates.length > 0) passBall(match, p, mates[0].q.x, mates[0].q.y);
        p.gkHold = 0;
      }
      p.tx = p.x;
      p.ty = p.y;
      return;
    }
    p.gkHold = 0;
    decideGoalkeeper(match, p, 0);
    return;
  }
  const ourBall = ball.owner && ball.owner.team === p.team;
  const theirBall = ball.owner && ball.owner.team !== p.team;

  if (ball.owner === p) {
    decideCarrier(match, p);
    return;
  }

  if (ourBall) {
    // Support: push up, offer a lane, one forward runs beyond the ball.
    const spot = attackingSpot(p, ball);
    if (p.role === 'FW' && match.rng() < 0.5) {
      spot.x += (p.team === 0 ? 1 : -1) * 90;
      spot.y = clamp(spot.y + (p.slot === 3 ? -70 : 70), PITCH.y + 20, PITCH.y + PITCH.h - 20);
    }
    p.tx = spot.x;
    p.ty = spot.y;
    return;
  }

  if (theirBall) {
    const carrier = ball.owner;
    const closest = nearestOutfield(match, p.team, carrier.x, carrier.y);
    if (p === closest) {
      // Press the carrier.
      p.tx = carrier.x;
      p.ty = carrier.y;
      return;
    }
    const second = nearestOutfield(match, p.team, carrier.x, carrier.y, closest);
    if (p === second) {
      // Cut the lane: stand between the carrier and the goal.
      p.tx = (carrier.x + attackGoalX(p.team)) / 2;
      p.ty = clamp((carrier.y + PITCH_CY) / 2, PITCH.y + 20, PITCH.y + PITCH.h - 20);
      return;
    }
    const spot = defendingSpot(p, ball);
    p.tx = spot.x;
    p.ty = spot.y;
    return;
  }

  // Loose ball: the nearest two chase it, the rest hold shape.
  const closest = nearestOutfield(match, p.team, ball.x, ball.y);
  const second = nearestOutfield(match, p.team, ball.x, ball.y, closest);
  if (p === closest || p === second) {
    const timeToBall = dist(p.x, p.y, ball.x, ball.y) / 240;
    p.tx = ball.x + ball.vx * timeToBall * 0.8;
    p.ty = ball.y + ball.vy * timeToBall * 0.8;
    return;
  }
  const spot = defendingSpot(p, ball);
  p.tx = spot.x;
  p.ty = spot.y;
}

export function updateAI(match, dt) {
  for (const p of match.players) {
    if (p.controlled) continue;
    p.decideIn -= dt;
    if (p.decideIn > 0) continue;
    p.decideIn = AI_DECISION_SECONDS * (0.8 + match.rng() * 0.4);
    decidePlayer(match, p);
  }
}

// Switch the user's control to the Foxes player best placed to play the
// ball: the carrier when we have it, else the nearest to the ball.
export function autoSwitchControl(match) {
  const ball = match.ball;
  let next = null;
  if (ball.owner && ball.owner.team === 0) {
    next = ball.owner;
  } else {
    let bestD = Infinity;
    for (const p of match.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        next = p;
      }
    }
  }
  if (next && next !== match.controlled) {
    if (match.controlled) match.controlled.controlled = false;
    match.controlled = next;
    next.controlled = true;
  }
}
