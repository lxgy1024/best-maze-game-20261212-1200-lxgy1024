// Deterministic screenshot scenes behind ?shot=start|play|deep|end&seed=N.
// Each scene plays the real rules forward with the mouse-route autopilot
// (route to the key, then part-way to the gate), so the frame is what a real
// run looks like at that moment and the same seed always gives the same frame.

import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN } from './render.js';

const STEP = 1 / 60;

/** Walk the keeper along the real corridors to (tx, ty), tick by tick. */
function walkTo(world, tx, ty, maxSeconds) {
  let guard = Math.floor((maxSeconds || 90) / STEP);
  const atTarget = () => Math.floor(world.player.x) === tx && Math.floor(world.player.y) === ty;
  while (!atTarget() && guard > 0 && !world.won) {
    if (world.over) {
      // The staging run must not end early: revive at the entrance, as a
      // fresh heart would, and keep walking the same maze.
      world.over = false;
      world.hearts = 3;
      world.player.x = world.start.x + 0.5;
      world.player.y = world.start.y + 0.5;
      world.player.invuln = 2;
    }
    if (world.autoPath.length === 0) world.routeTo(tx, ty);
    world.update(STEP, { x: 0, y: 0 });
    guard -= 1;
  }
  world.autoPath = [];
}

/** Walk a fraction of the corridor path toward (tx, ty), then stop mid-run. */
function walkPartway(world, tx, ty, fraction) {
  const px = Math.floor(world.player.x);
  const py = Math.floor(world.player.y);
  world.routeTo(tx, ty);
  const total = world.autoPath.length;
  const stopAt = Math.max(0, Math.floor(total * (1 - fraction)));
  let guard = 60 * 180;
  while (world.autoPath.length > stopAt && guard > 0) {
    if (world.over) {
      world.over = false;
      world.hearts = 3;
      world.player.x = world.start.x + 0.5;
      world.player.y = world.start.y + 0.5;
      world.player.invuln = 2;
      world.routeTo(tx, ty);
    }
    if (world.autoPath.length === 0) {
      if (Math.floor(world.player.x) === tx && Math.floor(world.player.y) === ty) break;
      world.routeTo(tx, ty);
      if (world.autoPath.length <= stopAt) break;
    }
    world.update(STEP, { x: 0, y: 0 });
    guard -= 1;
  }
  world.autoPath = world.autoPath.slice(0, 9); // breadcrumbs ahead, as a click leaves
}

function collectKeyAndAdvance(world, fraction) {
  for (const key of world.keys) {
    if (!key.taken) walkTo(world, key.x, key.y, 120);
  }
  walkPartway(world, world.exit.x, world.exit.y, fraction);
}

export function stageShot(name, world) {
  world.resetRun();
  // The staging autopilot walks head-on where a person would wait or loop
  // away from a sentry, so it stages with the keeper untouchable; every
  // corridor, pickup, step and explored cell is still the real rules'.
  const ghost = () => { world.player.invuln = 1e9; };
  const unghost = () => { world.player.invuln = 0; };
  if (name === 'play') {
    // Depth 2, key in hand, gate unlocked, map half filled, sentries about.
    world.loadLevel(2);
    ghost();
    collectKeyAndAdvance(world, 0.55);
    unghost();
    world.score = 640;
    world.totalTime = 96;
    world.totalSteps = 148;
    world.hearts = 3;
    world.oil = 0.72;
    world.say('Gate unlocked — run for the light!');
    return SCREEN_PLAY;
  }
  if (name === 'deep') {
    // Depth 5: bigger maze, two keys, rune rings, spikes, four sentries.
    world.loadLevel(5);
    ghost();
    const first = world.keys[0];
    if (first) walkTo(world, first.x, first.y, 150);
    const second = world.keys[1];
    if (second) walkPartway(world, second.x, second.y, 0.6);
    unghost();
    world.score = 2380;
    world.totalTime = 412;
    world.totalSteps = 588;
    world.totalShards = 31;
    world.hearts = 2;
    world.oil = 0.55;
    world.say('One key held — the second lock still waits.');
    return SCREEN_PLAY;
  }
  if (name === 'end') {
    // The dawn after depth 8: final tallies over the last maze.
    world.loadLevel(8);
    ghost();
    collectKeyAndAdvance(world, 0.85);
    unghost();
    world.score = 5120;
    world.totalTime = 843;
    world.totalSteps = 1214;
    world.totalShards = 74;
    world.hearts = 2;
    world.oil = 0.8;
    world.message = '';
    world.messageTime = 0;
    world.won = true;
    return SCREEN_WIN;
  }
  // start: title over a live depth-1 maze the keeper has begun to map.
  ghost();
  const key = world.keys[0];
  if (key) walkPartway(world, key.x, key.y, 0.45);
  unghost();
  world.hearts = 3;
  world.say('');
  world.messageTime = 0;
  return SCREEN_TITLE;
}
