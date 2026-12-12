// Canvas rendering for Lantern Labyrinth. Logical stage 960x720: a HUD strip
// across the top (depth, time, steps, score, hearts, keys, shards, lantern
// oil), the fogged maze on the left lit by the keeper's lantern, and a side
// panel on the right whose map fills in cell by cell as corridors are walked,
// with a compass to the next objective, a legend and touch controls.

import { WALL_N, WALL_E, WALL_S, WALL_W, cellIndex } from './maze.js';
import { FINAL_DEPTH } from './world.js';

export const STAGE_W = 960;
export const STAGE_H = 720;
export const SCREEN_TITLE = 'title';
export const SCREEN_HELP = 'help';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const MAZE_BOX = { x: 14, y: 68, w: 664, h: 638 };
const PANEL = { x: 690, y: 68, w: 256, h: 638 };

export function mazeLayout(maze) {
  const cell = Math.min(MAZE_BOX.w / maze.cols, MAZE_BOX.h / maze.rows);
  return {
    cell,
    ox: MAZE_BOX.x + (MAZE_BOX.w - cell * maze.cols) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.h - cell * maze.rows) / 2,
  };
}

export function cellAtPoint(maze, px, py) {
  const { cell, ox, oy } = mazeLayout(maze);
  const x = Math.floor((px - ox) / cell);
  const y = Math.floor((py - oy) / cell);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y };
}

/** Touch d-pad buttons in the side panel; input.js hit-tests the same list. */
export function dpadButtons() {
  const cx = PANEL.x + PANEL.w / 2;
  const cy = 614;
  const r = 23;
  const gap = 47;
  return [
    { dir: { x: 0, y: -1 }, label: '▲', x: cx, y: cy - gap, r },
    { dir: { x: 0, y: 1 }, label: '▼', x: cx, y: cy + gap * 0.62, r },
    { dir: { x: -1, y: 0 }, label: '◀', x: cx - gap, y: cy - gap * 0.19, r },
    { dir: { x: 1, y: 0 }, label: '▶', x: cx + gap, y: cy - gap * 0.19, r },
  ];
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

function text(ctx, str, x, y, size, colour, align, weight) {
  ctx.font = (weight || 600) + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = colour;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function drawBackground(ctx, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  grad.addColorStop(0, '#10142b');
  grad.addColorStop(0.55, '#0a0d1e');
  grad.addColorStop(1, '#070912');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  // Drifting ember motes in the dark around the board.
  for (let i = 0; i < 42; i += 1) {
    const x = ((i * 173.3 + t * (4 + (i % 5))) % STAGE_W);
    const y = (i * 97.7 + Math.sin(t * 0.7 + i) * 9) % STAGE_H;
    ctx.globalAlpha = 0.1 + 0.12 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.1));
    ctx.fillStyle = '#ffb340';
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, world, ui) {
  ctx.fillStyle = 'rgba(16,20,43,0.92)';
  roundRect(ctx, 10, 8, STAGE_W - 20, 52, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,64,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, '🏮 LANTERN LABYRINTH', 24, 34, 19, '#ffd98a', 'left', 800);
  const items = [
    ['DEPTH', world.depth + ' / ' + FINAL_DEPTH],
    ['TIME', formatTime(world.totalTime)],
    ['STEPS', String(world.totalSteps)],
    ['SCORE', String(world.score)],
    ['SHARDS', world.shardsGot + ' / ' + world.spec.shards],
    ['KEYS', world.keysHeld + ' / ' + world.spec.keys],
  ];
  const widths = [70, 62, 62, 74, 74, 58];
  let x = 322;
  items.forEach(([label, value], i) => {
    text(ctx, label, x, 22, 10, '#8fa3c8', 'left', 700);
    text(ctx, value, x, 42, 17, '#f4f7ff', 'left', 800);
    x += widths[i];
  });
  // Hearts and the lantern oil gauge at the right end.
  let hx = STAGE_W - 222;
  for (let i = 0; i < 3; i += 1) {
    text(ctx, i < world.hearts ? '♥' : '♡', hx, 34, 22, i < world.hearts ? '#ff6b81' : '#4a5570', 'center', 800);
    hx += 26;
  }
  text(ctx, 'OIL', STAGE_W - 104, 22, 10, '#8fa3c8', 'left', 700);
  ctx.fillStyle = '#232a47';
  roundRect(ctx, STAGE_W - 104, 32, 84, 11, 5);
  ctx.fill();
  const oilColour = world.oil > 0.3 ? '#ffb340' : '#ff5d5d';
  ctx.fillStyle = oilColour;
  if (world.oil > 0.01) {
    roundRect(ctx, STAGE_W - 104, 32, Math.max(9, 84 * world.oil), 11, 5);
    ctx.fill();
  }
  if (ui.muted) text(ctx, 'muted (M)', STAGE_W - 24, 52, 10, '#8fa3c8', 'right', 600);
}

function cellLight(world, x, y) {
  const dx = x + 0.5 - world.player.x;
  const dy = y + 0.5 - world.player.y;
  const d = Math.hypot(dx, dy);
  const radius = world.lanternRadius();
  return Math.max(0, 1 - d / (radius + 0.8));
}

function drawMaze(ctx, world, t) {
  const { maze } = world;
  const { cell, ox, oy } = mazeLayout(maze);
  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake * 14, (Math.random() - 0.5) * world.shake * 14);
  }
  // Board backing.
  ctx.fillStyle = '#05070f';
  roundRect(ctx, ox - 8, oy - 8, cell * maze.cols + 16, cell * maze.rows + 16, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,140,200,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const explored = world.explored[cellIndex(maze.cols, x, y)] === 1;
      const light = cellLight(world, x, y);
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (!explored && light <= 0) {
        ctx.fillStyle = '#0b0f22';
      } else {
        const warm = Math.min(1, light * 1.15);
        const base = explored ? 0.32 : 0.1;
        const r = Math.round(26 + warm * 92 + base * 30);
        const g = Math.round(32 + warm * 66 + base * 34);
        const b = Math.round(58 + warm * 26 + base * 52);
        ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
        if ((x + y) % 2 === 0) {
          ctx.fillRect(px, py, cell, cell);
          ctx.fillStyle = 'rgba(255,255,255,0.045)';
        }
      }
      ctx.fillRect(px, py, cell, cell);
    }
  }

  // Mouse-route breadcrumbs.
  ctx.fillStyle = 'rgba(122,224,255,0.75)';
  for (const node of world.autoPath) {
    ctx.beginPath();
    ctx.arc(ox + (node.x + 0.5) * cell, oy + (node.y + 0.5) * cell, Math.max(2.4, cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  drawExit(ctx, world, ox, oy, cell, t);
  for (const portal of world.portals) drawPortal(ctx, portal, ox, oy, cell, t);
  for (const spike of world.spikes) drawSpike(ctx, world, spike, ox, oy, cell);
  for (const flask of world.flasks) if (!flask.taken) drawFlask(ctx, flask, ox, oy, cell, t);
  for (const shard of world.shards) if (!shard.taken) drawShard(ctx, shard, ox, oy, cell, t);
  for (const key of world.keys) if (!key.taken) drawKey(ctx, key, ox, oy, cell, t);
  drawStart(ctx, world, ox, oy, cell);

  // Walls on top: thick stone segments, bright where the lantern reaches.
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const explored = world.explored[cellIndex(maze.cols, x, y)] === 1;
      const light = cellLight(world, x, y);
      if (!explored && light <= 0) {
        ctx.strokeStyle = 'rgba(70,84,140,0.28)';
      } else {
        const warm = Math.min(1, light * 1.2 + (explored ? 0.18 : 0));
        const r = Math.round(74 + warm * 118);
        const g = Math.round(86 + warm * 92);
        const b = Math.round(138 + warm * 42);
        ctx.strokeStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      }
      ctx.lineWidth = Math.max(3, cell * 0.17);
      const px = ox + x * cell;
      const py = oy + y * cell;
      const walls = maze.walls[cellIndex(maze.cols, x, y)];
      ctx.beginPath();
      if (walls & WALL_N) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & WALL_W) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (x === maze.cols - 1 && (walls & WALL_E)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (y === maze.rows - 1 && (walls & WALL_S)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }

  for (const s of world.sentries) drawSentry(ctx, world, s, ox, oy, cell, t);
  drawKeeper(ctx, world, ox, oy, cell, t);

  // Lantern glow over everything near the keeper.
  const gx = ox + world.player.x * cell;
  const gy = oy + world.player.y * cell;
  const glowR = world.lanternRadius() * cell * 1.15;
  const glow = ctx.createRadialGradient(gx, gy, cell * 0.2, gx, gy, glowR);
  glow.addColorStop(0, 'rgba(255,190,80,0.30)');
  glow.addColorStop(0.55, 'rgba(255,160,60,0.12)');
  glow.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(gx, gy, glowR, 0, Math.PI * 2);
  ctx.fill();

  for (const q of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - q.age / q.life);
    ctx.fillStyle = q.colour;
    ctx.beginPath();
    ctx.arc(ox + q.x * cell, oy + q.y * cell, Math.max(1.6, q.size * cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (world.messageTime > 0 && world.message) {
    ctx.globalAlpha = Math.min(1, world.messageTime);
    ctx.fillStyle = 'rgba(10,13,30,0.88)';
    const w = Math.min(620, 26 + world.message.length * 8.4);
    roundRect(ctx, MAZE_BOX.x + (MAZE_BOX.w - w) / 2, STAGE_H - 44, w, 32, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,64,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, world.message, MAZE_BOX.x + MAZE_BOX.w / 2, STAGE_H - 27, 15, '#ffe2ae', 'center', 700);
    ctx.globalAlpha = 1;
  }
}

function drawStart(ctx, world, ox, oy, cell) {
  const px = ox + (world.start.x + 0.5) * cell;
  const py = oy + (world.start.y + 0.5) * cell;
  ctx.strokeStyle = 'rgba(122,224,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, 'IN', px, py + cell * 0.02, Math.max(9, cell * 0.3), '#aee9ff', 'center', 800);
}

function drawExit(ctx, world, ox, oy, cell, t) {
  const px = ox + world.exit.x * cell;
  const py = oy + world.exit.y * cell;
  const cx = px + cell / 2;
  const cy = py + cell / 2;
  const unlocked = world.keysHeld >= world.spec.keys;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.5);
  glow.addColorStop(0, unlocked ? 'rgba(90,255,170,0.55)' : 'rgba(255,210,90,0.4)');
  glow.addColorStop(1, 'rgba(90,255,170,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Arched gate.
  ctx.fillStyle = unlocked ? '#14532d' : '#4a3510';
  roundRect(ctx, px + cell * 0.14, py + cell * 0.08, cell * 0.72, cell * 0.88, cell * 0.3);
  ctx.fill();
  ctx.strokeStyle = unlocked ? '#5affaa' : '#ffd25a';
  ctx.lineWidth = Math.max(2.4, cell * 0.09);
  ctx.stroke();
  ctx.fillStyle = unlocked ? 'rgba(140,255,195,' + (0.55 + pulse * 0.35) + ')' : 'rgba(60,44,16,0.9)';
  roundRect(ctx, px + cell * 0.26, py + cell * 0.2, cell * 0.48, cell * 0.76, cell * 0.2);
  ctx.fill();
  text(ctx, unlocked ? 'EXIT' : '🔒', cx, cy - cell * 0.08, Math.max(10, cell * (unlocked ? 0.3 : 0.42)), unlocked ? '#06351c' : '#ffe27a', 'center', 900);
  if (!unlocked) text(ctx, 'EXIT', cx, py + cell * 0.86, Math.max(8, cell * 0.24), '#ffe27a', 'center', 900);
}

function drawKey(ctx, key, ox, oy, cell, t) {
  const cx = ox + (key.x + 0.5) * cell;
  const cy = oy + (key.y + 0.5) * cell + Math.sin(t * 2.6 + key.x) * cell * 0.06;
  ctx.save();
  ctx.shadowColor = '#ffd25a';
  ctx.shadowBlur = 14;
  ctx.strokeStyle = '#ffe27a';
  ctx.lineWidth = Math.max(2.6, cell * 0.11);
  ctx.beginPath();
  ctx.arc(cx - cell * 0.14, cy - cell * 0.1, cell * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.02, cy + cell * 0.02);
  ctx.lineTo(cx + cell * 0.3, cy + cell * 0.3);
  ctx.moveTo(cx + cell * 0.18, cy + cell * 0.18);
  ctx.lineTo(cx + cell * 0.3, cy + cell * 0.08);
  ctx.moveTo(cx + cell * 0.27, cy + cell * 0.27);
  ctx.lineTo(cx + cell * 0.38, cy + cell * 0.16);
  ctx.stroke();
  ctx.restore();
}

function drawShard(ctx, shard, ox, oy, cell, t) {
  const cx = ox + (shard.x + 0.5) * cell;
  const cy = oy + (shard.y + 0.5) * cell + Math.sin(t * 3 + shard.phase) * cell * 0.07;
  const r = cell * 0.2;
  ctx.save();
  ctx.shadowColor = '#ff9a2e';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffb340';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.25);
  ctx.lineTo(cx + r * 0.75, cy);
  ctx.lineTo(cx, cy + r * 1.25);
  ctx.lineTo(cx - r * 0.75, cy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffe9bd';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.7);
  ctx.lineTo(cx + r * 0.36, cy);
  ctx.lineTo(cx, cy + r * 0.7);
  ctx.lineTo(cx - r * 0.36, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlask(ctx, flask, ox, oy, cell, t) {
  const cx = ox + (flask.x + 0.5) * cell;
  const cy = oy + (flask.y + 0.5) * cell + Math.sin(t * 2.2 + flask.x * 2) * cell * 0.05;
  ctx.save();
  ctx.shadowColor = '#57c8ff';
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#2e7fb8';
  roundRect(ctx, cx - cell * 0.17, cy - cell * 0.05, cell * 0.34, cell * 0.4, cell * 0.12);
  ctx.fill();
  ctx.fillStyle = '#9fe4ff';
  ctx.fillRect(cx - cell * 0.07, cy - cell * 0.24, cell * 0.14, cell * 0.2);
  ctx.fillStyle = 'rgba(200,245,255,0.85)';
  ctx.fillRect(cx - cell * 0.11, cy + cell * 0.1, cell * 0.22, cell * 0.16);
  ctx.restore();
}

function drawSpike(ctx, world, spike, ox, oy, cell) {
  const px = ox + spike.x * cell;
  const py = oy + spike.y * cell;
  const up = world.spikeUp(spike, world.levelTime);
  const warn = world.spikeWarn(spike, world.levelTime);
  ctx.fillStyle = warn ? 'rgba(255,90,90,0.35)' : 'rgba(90,40,60,0.45)';
  roundRect(ctx, px + cell * 0.12, py + cell * 0.12, cell * 0.76, cell * 0.76, cell * 0.14);
  ctx.fill();
  const h = up ? 0.62 : warn ? 0.3 : 0.13;
  ctx.fillStyle = up ? '#e8ecf7' : '#9aa6c4';
  for (let i = 0; i < 3; i += 1) {
    const bx = px + cell * (0.24 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(bx - cell * 0.1, py + cell * 0.84);
    ctx.lineTo(bx, py + cell * (0.84 - h));
    ctx.lineTo(bx + cell * 0.1, py + cell * 0.84);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPortal(ctx, portal, ox, oy, cell, t) {
  const cx = ox + (portal.x + 0.5) * cell;
  const cy = oy + (portal.y + 0.5) * cell;
  ctx.save();
  ctx.shadowColor = '#c792ff';
  ctx.shadowBlur = 14;
  for (let i = 0; i < 3; i += 1) {
    ctx.strokeStyle = 'rgba(199,146,255,' + (0.9 - i * 0.25) + ')';
    ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.beginPath();
    ctx.arc(cx, cy, cell * (0.36 - i * 0.1), t * (1.6 + i * 0.7) + i, t * (1.6 + i * 0.7) + i + Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSentry(ctx, world, s, ox, oy, cell, t) {
  const explored = world.explored[cellIndex(world.maze.cols, Math.floor(s.x), Math.floor(s.y))] === 1;
  const light = cellLight(world, Math.floor(s.x), Math.floor(s.y));
  if (!explored && light <= 0.02) return;
  const cx = ox + s.x * cell;
  const cy = oy + s.y * cell + Math.sin(t * 5 + s.phase) * cell * 0.04;
  const r = cell * 0.34;
  ctx.save();
  ctx.shadowColor = s.chasing ? '#ff4040' : '#7a1f3d';
  ctx.shadowBlur = s.chasing ? 18 : 8;
  // Hooded cloak.
  ctx.fillStyle = s.chasing ? '#8c1d2f' : '#5c2440';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.15);
  ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.5, cx + r * 0.85, cy + r * 1.1);
  ctx.quadraticCurveTo(cx, cy + r * 0.75, cx - r * 0.85, cy + r * 1.1);
  ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.5, cx, cy - r * 1.15);
  ctx.fill();
  ctx.fillStyle = '#1a0d18';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.42, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  // Burning eyes.
  ctx.fillStyle = s.chasing ? '#ffdf5a' : '#ff7a5a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.24, cy - r * 0.45, Math.max(1.8, r * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (s.chasing) text(ctx, '!', cx, cy - r * 1.7, Math.max(14, cell * 0.5), '#ff5d5d', 'center', 900);
}

function drawKeeper(ctx, world, ox, oy, cell, t) {
  const p = world.player;
  if (p.invuln > 0 && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  const cx = ox + p.x * cell;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * cell * 0.06 : Math.sin(t * 2.2) * cell * 0.02;
  const cy = oy + p.y * cell - bob;
  const r = cell * 0.34;
  // Teal cloak.
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.2);
  ctx.quadraticCurveTo(cx + r * 1.05, cy - r * 0.4, cx + r * 0.9, cy + r * 1.15);
  ctx.quadraticCurveTo(cx, cy + r * 0.8, cx - r * 0.9, cy + r * 1.15);
  ctx.quadraticCurveTo(cx - r * 1.05, cy - r * 0.4, cx, cy - r * 1.2);
  ctx.fill();
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = Math.max(1.6, cell * 0.05);
  ctx.stroke();
  // Face.
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.48, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#173a3a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.2 + p.faceX * r * 0.12, cy - r * 0.5 + p.faceY * r * 0.1, Math.max(1.5, r * 0.1), 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern, held toward the facing side.
  const lx = cx + (p.faceX !== 0 ? p.faceX * r * 1.25 : r * 1.1);
  const ly = cy + r * 0.25 + p.faceY * r * 0.5;
  ctx.save();
  ctx.shadowColor = '#ffb340';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#3a2a10';
  roundRect(ctx, lx - r * 0.3, ly - r * 0.42, r * 0.6, r * 0.84, r * 0.16);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  roundRect(ctx, lx - r * 0.19, ly - r * 0.3, r * 0.38, r * 0.6, r * 0.1);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.arc(lx, ly, r * 0.14 + Math.sin(t * 9) * r * 0.02, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawPanel(ctx, world, t) {
  ctx.fillStyle = 'rgba(14,18,40,0.94)';
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,140,200,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const x = PANEL.x + 16;
  text(ctx, '🗺 MAP — FILLS AS YOU WALK', x, PANEL.y + 20, 12.5, '#ffd98a', 'left', 800);
  drawMinimap(ctx, world, t);
  drawCompass(ctx, world);
  drawLegend(ctx, world);
  // Touch d-pad.
  for (const b of dpadButtons()) {
    ctx.fillStyle = 'rgba(35,42,71,0.9)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,64,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, b.label, b.x, b.y + 1, 16, '#ffe2ae', 'center', 800);
  }
  text(ctx, 'Arrows / WASD · click a corridor to walk', PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 12, 11, '#8fa3c8', 'center', 600);
}

function drawMinimap(ctx, world, t) {
  const { maze } = world;
  const boxW = PANEL.w - 32;
  const boxH = 186;
  const cell = Math.min(boxW / maze.cols, boxH / maze.rows);
  const ox = PANEL.x + (PANEL.w - cell * maze.cols) / 2;
  const oy = PANEL.y + 38 + (boxH - cell * maze.rows) / 2;
  ctx.fillStyle = '#070a18';
  roundRect(ctx, PANEL.x + 12, PANEL.y + 34, PANEL.w - 24, boxH + 10, 10);
  ctx.fill();
  text(ctx, Math.round(world.exploredFraction() * 100) + '% explored', PANEL.x + PANEL.w - 20, PANEL.y + boxH + 34, 11.5, '#7ae0ff', 'right', 800);
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!world.explored[cellIndex(maze.cols, x, y)]) continue;
      ctx.fillStyle = '#3d5a8a';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  ctx.strokeStyle = '#101830';
  ctx.lineWidth = Math.max(1, cell * 0.22);
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!world.explored[cellIndex(maze.cols, x, y)]) continue;
      const walls = maze.walls[cellIndex(maze.cols, x, y)];
      const px = ox + x * cell;
      const py = oy + y * cell;
      ctx.beginPath();
      if (walls & WALL_N) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & WALL_W) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (x === maze.cols - 1 && (walls & WALL_E)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (y === maze.rows - 1 && (walls & WALL_S)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }
  const dot = (cx, cy, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const key of world.keys) {
    if (!key.taken && world.explored[cellIndex(maze.cols, key.x, key.y)]) dot(key.x, key.y, '#ffe27a', Math.max(2.4, cell * 0.3));
  }
  for (const s of world.sentries) {
    const sx = Math.floor(s.x);
    const sy = Math.floor(s.y);
    if (world.explored[cellIndex(maze.cols, sx, sy)]) dot(sx, sy, '#ff5d5d', Math.max(2.2, cell * 0.26));
  }
  // Exit beacon: always marked, so the way out is worth finding.
  const ex = ox + (world.exit.x + 0.5) * cell;
  const ey = oy + (world.exit.y + 0.5) * cell;
  ctx.save();
  ctx.shadowColor = '#5affaa';
  ctx.shadowBlur = 9;
  ctx.fillStyle = '#5affaa';
  const r = Math.max(3.4, cell * 0.42) * (1 + 0.16 * Math.sin(t * 3.2));
  ctx.beginPath();
  ctx.moveTo(ex, ey - r);
  ctx.lineTo(ex + r, ey);
  ctx.lineTo(ex, ey + r);
  ctx.lineTo(ex - r, ey);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  text(ctx, 'EXIT', ex, ey - r - 8, 9, '#5affaa', 'center', 900);
  // Keeper.
  const px = ox + world.player.x * cell;
  const py = oy + world.player.y * cell;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, py, Math.max(3, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawCompass(ctx, world) {
  const y = PANEL.y + 252;
  const cx = PANEL.x + 44;
  const cy = y + 24;
  const target = world.objective();
  const dx = target.x + 0.5 - world.player.x;
  const dy = target.y + 0.5 - world.player.y;
  const angle = Math.atan2(dy, dx);
  const dist = Math.round(Math.hypot(dx, dy));
  ctx.fillStyle = '#0d1230';
  ctx.beginPath();
  ctx.arc(cx, cy, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,64,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, 'N', cx, cy - 19, 10, '#8fa3c8', 'center', 800);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = target.kind === 'key' ? '#ffe27a' : '#5affaa';
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.lineTo(-7, -6);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const label = target.kind === 'key' ? '🗝 Next: brass key' : '🚪 Next: exit gate';
  text(ctx, label, PANEL.x + 84, cy - 12, 15, '#f4f7ff', 'left', 800);
  text(ctx, dist + ' cells away · par ' + formatTime(world.spec.parSeconds), PANEL.x + 84, cy + 12, 12, '#8fa3c8', 'left', 600);
}

function drawLegend(ctx, world) {
  const x = PANEL.x + 16;
  let y = PANEL.y + 322;
  text(ctx, 'IN THE DARK', x, y, 12, '#ffd98a', 'left', 800);
  y += 21;
  const rows = [
    ['◆', '#ffb340', 'Ember shard +50 · feeds lantern'],
    ['🗝', '#ffe27a', 'Brass key · unlocks EXIT gate'],
    ['🧪', '#7ae0ff', 'Oil flask · refills light'],
    ['▲', '#e8ecf7', 'Spike plate · rises on a timer'],
    ['◉', '#c792ff', 'Rune ring · folds to twin (3+)'],
    ['👁', '#ff7a5a', 'Sentry · patrols & chases'],
  ];
  for (const [glyph, colour, label] of rows) {
    text(ctx, glyph, x + 9, y, 14, colour, 'center', 800);
    text(ctx, label, x + 26, y, 12.5, '#c9d6f2', 'left', 600);
    y += 20;
  }
  text(ctx, 'P pause · R restart · M mute · H help', x, y + 3, 11.5, '#8fa3c8', 'left', 600);
}

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = 'rgba(5,7,18,0.42)';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  const x = (STAGE_W - w) / 2 - 90;
  const y = (STAGE_H - h) / 2;
  ctx.fillStyle = 'rgba(13,17,40,0.94)';
  roundRect(ctx, x, y, w, h, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,64,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y, w, h };
}

function drawTitle(ctx, world, ui, t) {
  const p = overlayPanel(ctx, 532, 452);
  const cx = p.x + p.w / 2;
  text(ctx, '🏮', cx, p.y + 52, 44, '#ffd98a', 'center', 800);
  text(ctx, 'LANTERN LABYRINTH', cx, p.y + 104, 40, '#ffd98a', 'center', 900);
  text(ctx, 'Eight depths of fog, keys and sentries.', cx, p.y + 140, 17, '#c9d6f2', 'center', 600);
  const lines = [
    '🗝  Find the brass key, then run for the glowing EXIT gate.',
    '◆  Ember shards score and feed your shrinking lantern light.',
    '🗺  Your map fills in as you walk — the exit beacon always shows.',
    '👁  Sentries patrol and chase; spikes rise on a timer. 3 hearts.',
    '⏱  Every run is timed and counted: steps, shards, score.',
  ];
  let y = p.y + 182;
  for (const line of lines) {
    text(ctx, line, cx, y, 14.5, '#e8eefc', 'center', 600);
    y += 30;
  }
  const pulse = 0.72 + 0.28 * Math.sin(t * 3.4);
  ctx.globalAlpha = pulse;
  text(ctx, '▶  Press ENTER or tap to descend', cx, p.y + 372, 21, '#5affaa', 'center', 900);
  ctx.globalAlpha = 1;
  text(ctx, 'Arrows / WASD move · click a corridor to walk there · H help', cx, p.y + 408, 13, '#8fa3c8', 'center', 600);
  if (ui.best > 0) text(ctx, 'Best score ' + ui.best, cx, p.y + 432, 13, '#ffd98a', 'center', 700);
}

function drawHelp(ctx) {
  const p = overlayPanel(ctx, 580, 470);
  const cx = p.x + p.w / 2;
  text(ctx, 'HOW TO PLAY', cx, p.y + 44, 30, '#ffd98a', 'center', 900);
  const lines = [
    ['Move', 'Arrow keys / WASD, swipe, d-pad, or click a corridor'],
    ['Goal', 'Take every brass key, then step into the EXIT gate'],
    ['Lantern', 'Oil burns down and the light shrinks; shards + flasks refill'],
    ['Map', 'Explored corridors fill the side map; EXIT beacon always lit'],
    ['Compass', 'Points to the next key, then to the gate'],
    ['Sentries', 'Chase when the corridor distance is short — break away round a loop'],
    ['Spikes', 'Flash red, then rise; do not be standing there'],
    ['Rune rings', 'From depth 3, step in to fold across the maze'],
    ['Scoring', 'Shard 50 · key 150 · flask 25 · gate 300 + time & map bonuses'],
    ['Keys', 'P pause · R restart run · M mute · H this help'],
  ];
  let y = p.y + 92;
  for (const [k, v] of lines) {
    text(ctx, k, p.x + 36, y, 14.5, '#ffd98a', 'left', 800);
    text(ctx, v, p.x + 150, y, 14, '#e8eefc', 'left', 600);
    y += 33;
  }
  text(ctx, 'Press H or ENTER to return', cx, p.y + 438, 15, '#5affaa', 'center', 800);
}

function statRows(ctx, cx, y, rows) {
  for (const [label, value] of rows) {
    text(ctx, label, cx - 150, y, 16, '#8fa3c8', 'left', 700);
    text(ctx, value, cx + 150, y, 17, '#f4f7ff', 'right', 800);
    y += 32;
  }
  return y;
}

function drawEnd(ctx, world, ui, won) {
  const p = overlayPanel(ctx, 540, 470);
  const cx = p.x + p.w / 2;
  text(ctx, won ? '🌟 THE LANTERN PREVAILS' : '🌑 THE DARK WINS', cx, p.y + 54, 32, won ? '#5affaa' : '#ff8a8a', 'center', 900);
  text(ctx, won
    ? 'All eight depths crossed. The keeper climbs into dawn.'
    : 'The lantern gutters out at depth ' + world.depth + '.', cx, p.y + 92, 15.5, '#c9d6f2', 'center', 600);
  const rows = [
    ['Final score', String(world.score)],
    ['Best score', String(Math.max(ui.best, world.score))],
    ['Total time', formatTime(world.totalTime)],
    ['Total steps', String(world.totalSteps)],
    ['Ember shards', String(world.totalShards)],
    ['Depth reached', world.depth + ' / ' + FINAL_DEPTH],
    ['Hearts left', '♥'.repeat(world.hearts) || '—'],
    ['Map explored', Math.round(world.exploredFraction() * 100) + '%'],
  ];
  const y = statRows(ctx, cx, p.y + 140, rows);
  text(ctx, '▶  Press ENTER to light a new lantern', cx, y + 26, 19, '#5affaa', 'center', 900);
}

function drawPause(ctx) {
  const p = overlayPanel(ctx, 420, 220);
  const cx = p.x + p.w / 2;
  text(ctx, '⏸ PAUSED', cx, p.y + 70, 34, '#ffd98a', 'center', 900);
  text(ctx, 'The sentries hold their breath.', cx, p.y + 112, 15, '#c9d6f2', 'center', 600);
  text(ctx, 'P or ENTER to resume · R restart', cx, p.y + 162, 15, '#5affaa', 'center', 800);
}

export function draw(ctx, world, screen, ui) {
  const t = ui.time;
  drawBackground(ctx, t);
  drawMaze(ctx, world, t);
  drawPanel(ctx, world, t);
  drawHud(ctx, world, ui);
  if (screen === SCREEN_TITLE) drawTitle(ctx, world, ui, t);
  else if (screen === SCREEN_HELP) drawHelp(ctx);
  else if (screen === SCREEN_PAUSE) drawPause(ctx);
  else if (screen === SCREEN_OVER) drawEnd(ctx, world, ui, false);
  else if (screen === SCREEN_WIN) drawEnd(ctx, world, ui, true);
}
