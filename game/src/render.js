// Lantern Derby — rendering: stands and crowd, pitch, goals, players,
// ball, scoreboard, banners and screens. All drawing is canvas 2D;
// all art is drawn here, no image files.

import {
  BALL_RADIUS,
  GOAL_DEPTH,
  GOAL_MOUTH,
  MATCH_SECONDS,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  PLAYER_RADIUS,
  TEAMS,
  VIEW_H,
  VIEW_W,
} from './config.js';
import { mulberry32 } from './random.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// The crowd is a fixed scatter of dots around the pitch, seeded so it
// never changes between renders. Excitement makes them jump.
const CROWD = (() => {
  const rng = mulberry32(20261207);
  const dots = [];
  const colors = ['#ffd166', '#ef476f', '#8ecae6', '#f8f9fa', '#ff6b35', '#0e9594', '#b08968'];
  for (let i = 0; i < 520; i++) {
    const side = Math.floor(rng() * 4); // 0 top, 1 bottom, 2 left, 3 right
    let x;
    let y;
    if (side === 0) {
      x = 20 + rng() * (VIEW_W - 40);
      y = 14 + rng() * 82;
    } else if (side === 1) {
      x = 20 + rng() * (VIEW_W - 40);
      y = VIEW_H - 12 - rng() * 8;
    } else if (side === 2) {
      x = 14 + rng() * 44;
      y = PITCH.y + rng() * PITCH.h;
    } else {
      x = VIEW_W - 14 - rng() * 44;
      y = PITCH.y + rng() * PITCH.h;
    }
    dots.push({ x, y, r: 2.2 + rng() * 2.4, color: colors[Math.floor(rng() * colors.length)], phase: rng() * Math.PI * 2, speed: 2 + rng() * 3 });
  }
  return dots;
})();

function drawStands(ctx, match, time) {
  ctx.fillStyle = '#101c2e';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Floodlight glow at the corners.
  const glow = ctx.createRadialGradient(60, 40, 10, 60, 40, 260);
  glow.addColorStop(0, 'rgba(255, 240, 180, 0.20)');
  glow.addColorStop(1, 'rgba(255, 240, 180, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 320, 300);
  const glow2 = ctx.createRadialGradient(VIEW_W - 60, 40, 10, VIEW_W - 60, 40, 260);
  glow2.addColorStop(0, 'rgba(255, 240, 180, 0.20)');
  glow2.addColorStop(1, 'rgba(255, 240, 180, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(VIEW_W - 320, 0, 320, 300);

  // Crowd dots, jumping with the excitement level.
  const excite = match.crowdExcite;
  for (const dot of CROWD) {
    const jump = Math.max(0, Math.sin(time * dot.speed + dot.phase)) * excite * 7;
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.55 + excite * 0.45;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Advertising boards around the pitch (original slogans, no brands).
  ctx.fillStyle = '#0b1524';
  ctx.fillRect(PITCH.x - 8, PITCH.y - 10, PITCH.w + 16, 10);
  ctx.fillRect(PITCH.x - 8, PITCH.y + PITCH.h, PITCH.w + 16, 10);
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('LANTERN DERBY  •  PLAY UNDER THE LIGHTS  •  FOXES v HERONS', PITCH_CX, PITCH.y - 5);
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#35a24e' : '#2f9448';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const s = dir; // +1: box extends right from the left line
    ctx.strokeRect(gx, PITCH_CY - 130, 150 * s, 260);
    ctx.strokeRect(gx, PITCH_CY - 74, 62 * s, 148);
    ctx.beginPath();
    ctx.arc(gx + 104 * s, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc outside the box.
    ctx.beginPath();
    ctx.arc(gx + 104 * s, PITCH_CY, 62, dir === 1 ? -0.93 : Math.PI - 0.93, dir === 1 ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI],
    [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 16, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  for (const dir of [1, -1]) {
    const lineX = dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
    const netX = dir === 1 ? lineX - GOAL_DEPTH : lineX;
    const top = PITCH_CY - GOAL_MOUTH / 2;
    // Net.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.fillRect(netX, top, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(netX, top + (i * GOAL_MOUTH) / 6);
      ctx.lineTo(netX + GOAL_DEPTH, top + (i * GOAL_MOUTH) / 6);
      ctx.stroke();
    }
    for (let i = 0; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(netX + (i * GOAL_DEPTH) / 3, top);
      ctx.lineTo(netX + (i * GOAL_DEPTH) / 3, top + GOAL_MOUTH);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(lineX, top);
    ctx.lineTo(lineX, top + GOAL_MOUTH);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lineX, top, 5, 0, Math.PI * 2);
    ctx.arc(lineX, top + GOAL_MOUTH, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, p, time) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, PLAYER_RADIUS * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  // Motion smear.
  if (p.trail.length > 2) {
    ctx.strokeStyle = team.kit;
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = PLAYER_RADIUS * 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.trail[0].x, p.trail[0].y);
    for (const t of p.trail) ctx.lineTo(t.x, t.y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Controlled-player ring and marker.
  if (p.controlled) {
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (PLAYER_RADIUS + 6) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_RADIUS - 20);
    ctx.lineTo(p.x - 7, p.y - PLAYER_RADIUS - 30);
    ctx.lineTo(p.x + 7, p.y - PLAYER_RADIUS - 30);
    ctx.closePath();
    ctx.fill();
    // Stamina arc under the player.
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = p.stamina > 30 ? '#7ed491' : '#ef476f';
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_RADIUS + 11, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
  // Body: kit colour, darker ring, white number.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.kitDark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.face * (PLAYER_RADIUS + 4), p.y + p.faceY * (PLAYER_RADIUS + 4));
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Diving keeper leans.
  if (p.role === 'GK' && p.diveT > 0) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + (p.team === 0 ? -1 : 1) * 22, p.y + (p.ty > p.y ? 12 : -12));
    ctx.stroke();
  }
}

function drawBall(ctx, match) {
  const ball = match.ball;
  // Trail: the ball reads at speed.
  if (ball.trail.length > 2) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ball.trail[0].x, ball.trail[0].y - ball.trail[0].z);
    for (const t of ball.trail) ctx.lineTo(t.x, t.y - t.z);
    ctx.stroke();
  }
  const bx = ball.x;
  const by = ball.y - ball.z; // a rising shot lifts off its shadow
  const scale = 1 + ball.z / 220;
  // Shadow stays on the grass.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + BALL_RADIUS, BALL_RADIUS * (1 + ball.z / 300), BALL_RADIUS * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball: white with black patches.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, BALL_RADIUS * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(bx, by, BALL_RADIUS * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx, by, 2.4 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx - 3.6 * scale, by - 2.4 * scale, 1.5, 0, Math.PI * 2);
  ctx.arc(bx + 3.8 * scale, by + 2 * scale, 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Pass target hint: a small ring where the ball is heading.
  if (ball.passTarget && !ball.owner) {
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ball.passTarget.x, ball.passTarget.y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawParticles(ctx, match) {
  for (const p of match.particles) {
    ctx.save();
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    ctx.restore();
  }
}

function drawScoreboard(ctx, match) {
  const barW = 560;
  const barH = 52;
  const x = (VIEW_W - barW) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(8, 18, 32, 0.88)';
  roundRect(ctx, x, y, barW, barH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, barW, barH, 12);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText(TEAMS[0].name.toUpperCase(), x + 118, y + 19);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.fillText(TEAMS[1].name.toUpperCase(), x + barW - 118, y + 19);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${match.score[0]}  :  ${match.score[1]}`, x + barW / 2, y + 21);

  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(formatClock(match.clock), x + barW / 2, y + 43);
  // Match minute: the 2:00 match maps onto a 90-minute clock for flavour.
  const minute = Math.round((1 - match.clock / MATCH_SECONDS) * 90);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${minute}'`, x + 14, y + 43);
  ctx.textAlign = 'right';
  ctx.fillText(`SHOTS ${match.stats.shots[0]}-${match.stats.shots[1]}`, x + barW - 14, y + 43);
  ctx.textAlign = 'center';
}

function drawHints(ctx, match) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (match.phase === 'play' || match.phase === 'kickoff') {
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    const hint = match.ball.owner && match.ball.owner.team === 0
      ? 'CLICK to pass  •  SPACE to shoot  •  SHIFT to sprint  •  P to pause'
      : 'Your Foxes are defending — win the ball back!';
    ctx.fillText(hint, VIEW_W / 2, VIEW_H - 8 + 0);
    // Controlled player's stamina bar, bottom left.
    if (match.controlled) {
      const p = match.controlled;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText(`#${p.num} STAMINA`, 18, VIEW_H - 26);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(18, VIEW_H - 20, 150, 8);
      ctx.fillStyle = p.stamina > 30 ? '#7ed491' : '#ef476f';
      ctx.fillRect(18, VIEW_H - 20, 150 * (p.stamina / 100), 8);
      ctx.textAlign = 'center';
    }
  }
}

function drawBanner(ctx, match) {
  const banner = match.banner;
  if (!banner) return;
  const t = match.phaseT;
  const appear = Math.min(1, t / 0.18);
  const alpha = banner.dur === Infinity ? 1 : t > banner.dur - 0.4 ? Math.max(0, (banner.dur - t) / 0.4) : 1;
  ctx.save();
  ctx.globalAlpha = alpha * appear;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd166';
  ctx.fillText(banner.title, VIEW_W / 2, VIEW_H / 2 - 30);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(banner.sub, VIEW_W / 2, VIEW_H / 2 + 22);
  ctx.restore();
}

function drawTitle(ctx, match) {
  ctx.fillStyle = 'rgba(6, 14, 26, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('A  FIVE-A-SIDE  DERBY  UNDER  THE  LIGHTS', VIEW_W / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 24;
  ctx.fillText('LANTERN DERBY', VIEW_W / 2, 246);
  ctx.shadowBlur = 0;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.fillText('EMBER FOXES', VIEW_W / 2 - 190, 316);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('v', VIEW_W / 2, 316);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.fillText('HARBOUR HERONS', VIEW_W / 2 + 190, 316);
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fillText('First to the final whistle wins. Two minutes, five a side, one ball.', VIEW_W / 2, 366);
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('Press ENTER or click to kick off', VIEW_W / 2, 420);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillText('WASD / ARROWS — move    •    CLICK — pass toward the mouse', VIEW_W / 2, 470);
  ctx.fillText('SPACE or RIGHT-CLICK — shoot at goal    •    SHIFT — sprint (uses stamina)', VIEW_W / 2, 496);
  ctx.fillText('P — pause    •    R — restart after full time', VIEW_W / 2, 522);
}

function drawFullTime(ctx, match) {
  ctx.fillStyle = 'rgba(6, 14, 26, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillText(
    `Shots ${match.stats.shots[0]}–${match.stats.shots[1]}   •   Passes ${match.stats.passes[0]}–${match.stats.passes[1]}`,
    VIEW_W / 2,
    VIEW_H / 2 + 100,
  );
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW_W / 2, VIEW_H / 2 + 140);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6, 14, 26, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 44);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function draw(ctx, match, time, paused) {
  drawStands(ctx, match, time);
  drawPitch(ctx);
  drawGoals(ctx);
  drawParticles(ctx, match);
  // Players: goalkeepers first, then outfield, so the ball draws on top.
  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, time);
  drawBall(ctx, match);
  drawScoreboard(ctx, match);
  drawHints(ctx, match);
  if (match.phase === 'title') drawTitle(ctx, match);
  if (match.phase === 'fulltime') drawFullTime(ctx, match);
  if (match.banner && match.phase !== 'title') drawBanner(ctx, match);
  if (paused) drawPaused(ctx);
}
