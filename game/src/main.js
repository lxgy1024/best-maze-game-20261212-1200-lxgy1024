// Lantern Labyrinth entry point: wires the world, renderer, input and audio
// together, owns the screen state machine (title / help / play / pause /
// game over / victory), scales the 960x720 stage to the window, and honours
// ?shot=start|play|deep|end&seed=N for deterministic screenshot scenes.

import { World, EVENT_SHARD, EVENT_KEY, EVENT_OIL, EVENT_HURT, EVENT_UNLOCK, EVENT_CLEAR, EVENT_OVER, EVENT_PORTAL, EVENT_BUMP, EVENT_STEP, EVENT_ALARM } from './world.js';
import { draw, STAGE_W, STAGE_H, SCREEN_TITLE, SCREEN_HELP, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_OVER, SCREEN_WIN } from './render.js';
import { Input } from './input.js';
import { LanternAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261212;
const shot = params.get('shot');

const world = new World(seed);
const audio = new LanternAudio();
const ui = { time: 0, muted: false, best: Number(localStorage.getItem('lantern-labyrinth-best') || 0) };
let screen = SCREEN_TITLE;
let previousScreen = SCREEN_TITLE;
let stepTick = 0;

if (shot) {
  screen = stageShot(shot, world);
  ui.time = 2.4; // a fixed, lively frame: glow pulsing, shards bobbing
  if (screen === SCREEN_WIN) ui.best = Math.max(ui.best, world.score);
}

function announce(message) {
  if (status) status.textContent = message;
}

function startRun() {
  world.resetRun();
  screen = SCREEN_PLAY;
  world.say('Depth 1 — find the brass key, then the EXIT gate.');
  announce('Lantern Labyrinth started. Depth 1.');
}

function onAction(action) {
  audio.ensure();
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  if (action === 'mute') {
    ui.muted = audio.toggleMute();
    return;
  }
  if (action === 'help') {
    if (screen === SCREEN_HELP) screen = previousScreen;
    else {
      previousScreen = screen === SCREEN_PLAY ? SCREEN_PAUSE : screen;
      screen = SCREEN_HELP;
    }
    return;
  }
  if (action === 'restart') {
    startRun();
    return;
  }
  if (action === 'pause') {
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSE;
    else if (screen === SCREEN_PAUSE) screen = SCREEN_PLAY;
    return;
  }
  if (action === 'confirm' || action === 'tap') {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startRun();
    else if (screen === SCREEN_PAUSE) screen = SCREEN_PLAY;
    else if (screen === SCREEN_HELP) screen = previousScreen === SCREEN_PAUSE ? SCREEN_PLAY : previousScreen;
  }
}

const input = new Input(canvas, {
  onAction,
  maze: () => world.maze,
  onRoute: (cell) => {
    audio.ensure();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      startRun();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (world.routeTo(cell.x, cell.y)) audio.tone(520, 0.08, 'sine', 0.07, 700);
  },
});

function playEvents(events) {
  if (events & EVENT_SHARD) audio.shard(world.totalShards);
  if (events & EVENT_KEY) audio.key();
  if (events & EVENT_UNLOCK) audio.unlock();
  if (events & EVENT_OIL) audio.oil();
  if (events & EVENT_PORTAL) audio.portal();
  if (events & EVENT_ALARM) audio.alarm();
  if (events & EVENT_BUMP) audio.bump();
  if (events & EVENT_STEP) {
    stepTick += 1;
    if (stepTick % 2 === 0) audio.step();
  }
  if (events & EVENT_HURT) audio.hurt();
  if (events & EVENT_CLEAR) {
    audio.clear();
    const c = world.lastClear;
    if (c && !world.won) {
      world.say('Depth ' + c.depth + ' cleared in ' + Math.round(c.time) + 's · ' + c.steps + ' steps · map ' + Math.round(c.explored * 100) + '% · bonus +' + (c.timeBonus + c.mapBonus));
    }
    announce('Depth cleared. Score ' + world.score + '.');
  }
  if (world.won && screen === SCREEN_PLAY) {
    screen = SCREEN_WIN;
    audio.clear();
    announce('Victory. Final score ' + world.score + '.');
  }
  if ((events & EVENT_OVER) || (world.over && screen === SCREEN_PLAY)) {
    screen = SCREEN_OVER;
    audio.over();
    announce('Game over at depth ' + world.depth + '. Score ' + world.score + '.');
  }
  if (world.score > ui.best) {
    ui.best = world.score;
    try {
      localStorage.setItem('lantern-labyrinth-best', String(ui.best));
    } catch (err) {
      // Private-mode storage may refuse; the run itself is unaffected.
    }
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 120;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!shot) ui.time += dt;
  if (screen === SCREEN_PLAY && !shot) {
    accumulator += dt;
    while (accumulator >= STEP) {
      const events = world.update(STEP, input.direction(now));
      if (events) playEvents(events);
      accumulator -= STEP;
      if (screen !== SCREEN_PLAY) {
        accumulator = 0;
        break;
      }
    }
  } else if (screen === SCREEN_TITLE && !shot) {
    // The title maze breathes: sentries patrol behind the panel, but the
    // keeper is untouchable until the run actually starts.
    world.player.invuln = 1;
    world.update(Math.min(dt, 1 / 30), { x: 0, y: 0 });
    world.levelTime = 0;
    world.totalTime = 0;
    world.oil = 1;
    world.hearts = 3;
  }
  // Letterbox the logical stage into the window.
  const scale = Math.min(canvas.width / STAGE_W, canvas.height / STAGE_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070912';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - STAGE_W * scale) / 2, (canvas.height - STAGE_H * scale) / 2);
  draw(ctx, world, screen, ui);
}
requestAnimationFrame(frame);
