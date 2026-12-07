// Lantern Derby — match state: teams, players, ball, clock and phases.
// This file owns what a match *is*; physics.js moves it, ai.js decides
// for it, render.js draws it.

import {
  BALL_RADIUS,
  FORMATION,
  GOAL_CELEBRATION_SECONDS,
  KICKOFF_COUNTDOWN_SECONDS,
  MATCH_SECONDS,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_RADIUS,
  TEAMS,
} from './config.js';
import { mulberry32, range } from './random.js';

export function goalLineX(team) {
  // The goal a team defends: Foxes (0) defend the left line, Herons (1) the right.
  return team === 0 ? PITCH.x : PITCH.x + PITCH.w;
}

export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.w : PITCH.x;
}

export function formationSpot(team, slot) {
  const spot = FORMATION[slot];
  const u = team === 0 ? spot.u : 1 - spot.u;
  return {
    x: PITCH.x + u * PITCH.w,
    y: PITCH.y + spot.v * PITCH.h,
  };
}

function makePlayer(team, slot, rng) {
  const spot = formationSpot(team, slot);
  return {
    team,
    slot,
    role: FORMATION[slot].role,
    num: FORMATION[slot].num,
    x: spot.x,
    y: spot.y,
    hx: spot.x, // home position (formation anchor)
    hy: spot.y,
    vx: 0,
    vy: 0,
    tx: spot.x, // AI movement target
    ty: spot.y,
    face: TEAMS[team].attackDir, // -1 left, +1 right (facing angle sign)
    faceY: 0,
    stamina: 100,
    hasBall: false,
    kickCooldown: 0,
    stealCooldown: 0,
    decideIn: range(rng, 0, 0.25), // stagger AI decisions
    diveT: 0, // goalkeeper dive timer
    diveX: 0,
    diveY: 0,
    controlled: false,
    trail: [],
  };
}

export function createMatch(seed = 1) {
  const rng = mulberry32(seed);
  const players = [];
  for (let team = 0; team < 2; team++) {
    for (let slot = 0; slot < FORMATION.length; slot++) {
      players.push(makePlayer(team, slot, rng));
    }
  }
  const match = {
    rng,
    seed,
    phase: 'title', // title | kickoff | play | goal | fulltime
    phaseT: 0,
    clock: MATCH_SECONDS,
    score: [0, 0],
    stats: { shots: [0, 0], passes: [0, 0], saves: [0, 0] },
    players,
    ball: {
      x: PITCH_CX,
      y: PITCH_CY,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      owner: null, // player object, or null when loose
      looseT: 0, // seconds since the ball was last owned
      passTarget: null, // player the ball was passed to
      trail: [],
    },
    controlled: null, // the player's Foxes player
    kickoffTeam: 0,
    lastScorer: null,
    winner: null,
    banner: null, // { title, sub, t, dur }
    crowdExcite: 0.25,
    particles: [],
    message: '',
    shotMode: null,
    audio: null, // set by main.js (createAudio)
  };
  resetPositions(match, 0);
  return match;
}

export function resetPositions(match, kickoffTeam) {
  match.kickoffTeam = kickoffTeam;
  for (const p of match.players) {
    const spot = formationSpot(p.team, p.slot);
    // Kickoff shape: the kicking team's forwards start either side of the centre spot.
    if (p.team === kickoffTeam && p.role === 'FW') {
      p.x = PITCH_CX + (p.slot === 3 ? -26 : 26);
      p.y = PITCH_CY + (p.slot === 3 ? -14 : 14);
    } else {
      p.x = spot.x;
      p.y = spot.y;
    }
    p.hx = spot.x;
    p.hy = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.tx = p.x;
    p.ty = p.y;
    p.face = TEAMS[p.team].attackDir;
    p.faceY = 0;
    p.hasBall = false;
    p.kickCooldown = 0;
    p.stealCooldown = 0;
    p.diveT = 0;
    p.trail.length = 0;
  }
  match.ball.x = PITCH_CX;
  match.ball.y = PITCH_CY;
  match.ball.z = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.vz = 0;
  match.ball.owner = null;
  match.ball.looseT = 0;
  match.ball.passTarget = null;
  match.ball.trail.length = 0;
  // The kickoff team's lead forward takes the ball at the centre spot.
  const taker = match.players.find(
    (p) => p.team === kickoffTeam && p.role === 'FW' && p.num === 9,
  );
  giveBall(match, taker);
  match.particles.length = 0;
}

export function giveBall(match, player) {
  if (match.ball.owner) match.ball.owner.hasBall = false;
  match.ball.owner = player;
  match.ball.passTarget = null;
  match.ball.looseT = 0;
  if (player) {
    player.hasBall = true;
    match.ball.x = player.x + player.face * (PLAYER_RADIUS + BALL_RADIUS + 2);
    match.ball.y = player.y + player.faceY * (PLAYER_RADIUS + BALL_RADIUS + 2);
    match.ball.z = 0;
    match.ball.vx = 0;
    match.ball.vy = 0;
    match.ball.vz = 0;
  }
}

export function looseBall(match, vx, vy, vz = 0) {
  if (match.ball.owner) match.ball.owner.hasBall = false;
  match.ball.owner = null;
  match.ball.vx = vx;
  match.ball.vy = vy;
  match.ball.vz = vz;
  match.ball.looseT = 0;
}

export function setPhase(match, phase, banner = null) {
  match.phase = phase;
  match.phaseT = 0;
  match.banner = banner;
}

export function startKickoff(match, kickoffTeam) {
  resetPositions(match, kickoffTeam);
  setPhase(match, 'kickoff', {
    title: 'KICK OFF',
    sub: `${TEAMS[kickoffTeam].name} to start`,
    dur: KICKOFF_COUNTDOWN_SECONDS,
  });
  match.audio?.whistle(1);
}

export function celebrateGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  match.lastScorer = scoringTeam;
  match.crowdExcite = 1;
  const scorer = TEAMS[scoringTeam];
  setPhase(match, 'goal', {
    title: 'GOAL!',
    sub: `${scorer.name} — ${match.score[0]} : ${match.score[1]}`,
    dur: GOAL_CELEBRATION_SECONDS,
  });
  match.audio?.cheer();
  match.audio?.horn();
  spawnConfetti(match, attackGoalX(scoringTeam));
}

export function endMatch(match) {
  const [a, b] = match.score;
  match.winner = a === b ? null : a > b ? 0 : 1;
  const result = match.winner === null
    ? 'A draw under the lanterns'
    : `${TEAMS[match.winner].name} take the derby!`;
  setPhase(match, 'fulltime', {
    title: 'FULL TIME',
    sub: `${match.score[0]} : ${match.score[1]} — ${result}`,
    dur: Infinity,
  });
  match.audio?.whistle(3);
  match.crowdExcite = match.winner === 0 ? 1 : 0.5;
}

export function spawnConfetti(match, x) {
  const rng = match.rng;
  const colors = ['#ffd166', '#ff6b35', '#0e9594', '#ffffff', '#ef476f'];
  for (let i = 0; i < 90; i++) {
    match.particles.push({
      x: x + range(rng, -60, 60),
      y: PITCH_CY + range(rng, -90, 90),
      vx: range(rng, -160, 160),
      vy: range(rng, -260, -40),
      life: range(rng, 1.2, 2.4),
      maxLife: 2.4,
      color: colors[Math.floor(rng() * colors.length)],
      size: range(rng, 3, 7),
      spin: range(rng, -6, 6),
      rot: range(rng, 0, Math.PI * 2),
    });
  }
}

export function spawnGrassKick(match, x, y) {
  for (let i = 0; i < 6; i++) {
    match.particles.push({
      x,
      y,
      vx: range(match.rng, -60, 60),
      vy: range(match.rng, -90, -10),
      life: range(match.rng, 0.25, 0.5),
      maxLife: 0.5,
      color: '#7ed491',
      size: range(match.rng, 2, 4),
      spin: 0,
      rot: 0,
    });
  }
}

export function updateParticles(match, dt) {
  const keep = [];
  for (const p of match.particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 320 * dt;
    p.rot += p.spin * dt;
    keep.push(p);
  }
  match.particles = keep;
  match.crowdExcite = Math.max(0.22, match.crowdExcite - dt * 0.25);
}
