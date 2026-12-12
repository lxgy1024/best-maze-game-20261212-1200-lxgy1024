// World rules for Lantern Labyrinth: eight seeded depths of growing mazes.
// Each depth hides brass keys that unlock the exit gate, ember shards worth
// score and lantern oil, oil flasks, spike plates on a timer, rune portals
// from depth 3, and sentries that patrol corridors and chase what their
// lantern-light catches. The keeper's own lantern burns oil and its radius
// shrinks, so dawdling in dead ends literally darkens the map; the explored
// map fills in as you walk and is the run's memory. Everything is counted:
// time, steps, shards, keys, hearts and score.

import { Rng } from './random.js';
import { generateMaze, findPath, distanceField, farthestCell, deadEnds, cellIndex, hasWall, WALL_N, WALL_E, WALL_S, WALL_W } from './maze.js';

export const EVENT_NONE = 0;
export const EVENT_SHARD = 1;
export const EVENT_KEY = 2;
export const EVENT_OIL = 4;
export const EVENT_HURT = 8;
export const EVENT_UNLOCK = 16;
export const EVENT_CLEAR = 32;
export const EVENT_OVER = 64;
export const EVENT_PORTAL = 128;
export const EVENT_BUMP = 256;
export const EVENT_STEP = 512;
export const EVENT_ALARM = 1024;

export const FINAL_DEPTH = 8;
export const PLAYER_SPEED = 4.6; // cells per second
const PLAYER_RADIUS = 0.3;

export function levelSpec(depth) {
  const d = Math.min(depth, 14);
  return {
    depth,
    cols: 13 + d * 2,
    rows: 9 + Math.floor(d * 1.4),
    keys: depth >= 4 ? 2 : 1,
    shards: 6 + d * 2,
    flasks: 2 + Math.floor(d / 2),
    spikes: depth >= 2 ? 2 + d : 0,
    sentries: depth === 1 ? 1 : Math.min(2 + Math.floor(d / 2), 6),
    portals: depth >= 3 ? 1 : 0,
    braid: 0.32 + Math.min(0.3, d * 0.03),
    oilSeconds: 95 + d * 14,
    parSeconds: 55 + d * 22,
  };
}

export class World {
  constructor(seed) {
    this.seed = seed;
    this.resetRun();
  }

  resetRun() {
    this.depth = 1;
    this.score = 0;
    this.hearts = 3;
    this.totalTime = 0;
    this.totalSteps = 0;
    this.totalShards = 0;
    this.won = false;
    this.over = false;
    this.loadLevel(1);
  }

  loadLevel(depth) {
    this.depth = depth;
    const spec = levelSpec(depth);
    this.spec = spec;
    const rng = new Rng(this.seed * 100003 + depth * 7919);
    this.rng = rng;
    this.maze = generateMaze(spec.cols, spec.rows, rng, spec.braid);
    this.start = { x: 0, y: spec.rows - 1 };
    const far = farthestCell(this.maze, this.start.x, this.start.y);
    this.exit = { x: far.x, y: far.y };
    this.solutionLength = far.dist;
    const distFromStart = distanceField(this.maze, this.start.x, this.start.y);
    const taken = new Set([cellIndex(spec.cols, this.start.x, this.start.y), cellIndex(spec.cols, this.exit.x, this.exit.y)]);
    const place = (minDist, preferDeadEnds) => {
      const ends = rng.shuffle(deadEnds(this.maze).slice());
      const pool = [];
      for (let y = 0; y < spec.rows; y += 1) {
        for (let x = 0; x < spec.cols; x += 1) {
          const i = cellIndex(spec.cols, x, y);
          if (!taken.has(i) && distFromStart[i] >= minDist) pool.push({ x, y, d: distFromStart[i] });
        }
      }
      rng.shuffle(pool);
      if (preferDeadEnds) {
        for (const e of ends) {
          const i = cellIndex(spec.cols, e.x, e.y);
          if (!taken.has(i) && distFromStart[i] >= minDist) {
            taken.add(i);
            return e;
          }
        }
      }
      const cell = pool[0] || { x: 1, y: 1 };
      taken.add(cellIndex(spec.cols, cell.x, cell.y));
      return cell;
    };
    this.keys = [];
    for (let i = 0; i < spec.keys; i += 1) {
      const c = place(Math.floor(far.dist * (0.35 + i * 0.2)), true);
      this.keys.push({ x: c.x, y: c.y, taken: false });
    }
    this.shards = [];
    for (let i = 0; i < spec.shards; i += 1) {
      const c = place(3, i % 2 === 0);
      this.shards.push({ x: c.x, y: c.y, taken: false, phase: rng.range(0, 6.28) });
    }
    this.flasks = [];
    for (let i = 0; i < spec.flasks; i += 1) {
      const c = place(5, false);
      this.flasks.push({ x: c.x, y: c.y, taken: false });
    }
    this.spikes = [];
    for (let i = 0; i < spec.spikes; i += 1) {
      const c = place(6, false);
      this.spikes.push({ x: c.x, y: c.y, phase: rng.range(0, 2.4) });
    }
    this.portals = [];
    if (spec.portals > 0) {
      const a = place(Math.floor(far.dist * 0.25), true);
      const b = place(Math.floor(far.dist * 0.55), true);
      this.portals = [{ x: a.x, y: a.y, pair: 1 }, { x: b.x, y: b.y, pair: 0 }];
    }
    this.sentries = [];
    for (let i = 0; i < spec.sentries; i += 1) {
      const c = place(Math.floor(far.dist * 0.45), false);
      this.sentries.push({
        x: c.x + 0.5, y: c.y + 0.5, home: { x: c.x, y: c.y },
        path: [], pathAt: 0, repath: rng.range(0, 0.5), chasing: false,
        speed: 1.3 + depth * 0.1, phase: rng.range(0, 6.28), alarmCool: 0,
      });
    }
    this.player = {
      x: this.start.x + 0.5, y: this.start.y + 0.5,
      faceX: 1, faceY: 0, moving: false, walkPhase: 0, invuln: 0, bumpCool: 0,
    };
    this.keysHeld = 0;
    this.shardsGot = 0;
    this.levelTime = 0;
    this.levelSteps = 0;
    this.oil = 1; // fraction of the lantern's tank
    this.explored = new Uint8Array(spec.cols * spec.rows);
    this.exploredCount = 0;
    this.autoPath = [];
    this.portalCool = 0;
    this.message = '';
    this.messageTime = 0;
    this.particles = [];
    this.shake = 0;
    this.lastCell = { x: this.start.x, y: this.start.y };
    this.revealAround(this.start.x, this.start.y, this.lanternRadius());
  }

  lanternRadius() {
    return 1.6 + this.oil * 3.4; // cells; a full lantern sees five across
  }

  revealAround(cx, cy, radius) {
    const r = Math.ceil(radius);
    for (let y = cy - r; y <= cy + r; y += 1) {
      for (let x = cx - r; x <= cx + r; x += 1) {
        if (x < 0 || y < 0 || x >= this.maze.cols || y >= this.maze.rows) continue;
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > radius * radius + 0.6) continue;
        const i = cellIndex(this.maze.cols, x, y);
        if (!this.explored[i]) {
          this.explored[i] = 1;
          this.exploredCount += 1;
        }
      }
    }
  }

  exploredFraction() {
    return this.exploredCount / (this.maze.cols * this.maze.rows);
  }

  say(text) {
    this.message = text;
    this.messageTime = 3.2;
  }

  burst(x, y, colour, n, speed) {
    for (let i = 0; i < n; i += 1) {
      const a = this.rng.range(0, Math.PI * 2);
      const v = this.rng.range(0.4, 1) * (speed || 1.6);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4,
        life: this.rng.range(0.35, 0.8), age: 0, colour, size: this.rng.range(0.04, 0.1),
      });
    }
  }

  /** Mouse route: walk the shortest corridor path to a clicked cell. */
  routeTo(tx, ty) {
    const px = Math.floor(this.player.x);
    const py = Math.floor(this.player.y);
    if (tx < 0 || ty < 0 || tx >= this.maze.cols || ty >= this.maze.rows) return false;
    const path = findPath(this.maze, px, py, tx, ty);
    if (path.length < 2) return false;
    this.autoPath = path.slice(1);
    return true;
  }

  spikeUp(spike, t) {
    const cycle = (t + spike.phase) % 2.4;
    return cycle > 1.5; // raised for the last 0.9s of each 2.4s cycle
  }

  spikeWarn(spike, t) {
    const cycle = (t + spike.phase) % 2.4;
    return cycle > 1.15 && cycle <= 1.5;
  }

  hurt(cause) {
    if (this.player.invuln > 0 || this.over) return EVENT_NONE;
    this.hearts -= 1;
    this.shake = 0.45;
    this.burst(this.player.x, this.player.y, '#ff5d5d', 22, 2.2);
    if (this.hearts <= 0) {
      this.over = true;
      return EVENT_HURT | EVENT_OVER;
    }
    this.player.x = this.start.x + 0.5;
    this.player.y = this.start.y + 0.5;
    this.player.invuln = 2.2;
    this.autoPath = [];
    this.oil = Math.max(this.oil, 0.45);
    this.say(cause === 'sentry' ? 'Caught! Back to the entrance.' : 'Spikes! Back to the entrance.');
    for (const s of this.sentries) {
      s.x = s.home.x + 0.5;
      s.y = s.home.y + 0.5;
      s.path = [];
      s.chasing = false;
    }
    return EVENT_HURT;
  }

  moveAxis(dx, dy) {
    const p = this.player;
    p.x += dx;
    p.y += dy;
    const r = PLAYER_RADIUS;
    // Clamp against the walls of the cell the keeper stands in; corridor
    // corners are handled by clamping each axis against its own wall.
    const cx = Math.floor(p.x);
    const cy = Math.floor(p.y);
    if (hasWall(this.maze, cx, cy, WALL_W) && p.x - r < cx) p.x = cx + r;
    if (hasWall(this.maze, cx, cy, WALL_E) && p.x + r > cx + 1) p.x = cx + 1 - r;
    if (hasWall(this.maze, cx, cy, WALL_N) && p.y - r < cy) p.y = cy + r;
    if (hasWall(this.maze, cx, cy, WALL_S) && p.y + r > cy + 1) p.y = cy + 1 - r;
    p.x = Math.max(r, Math.min(this.maze.cols - r, p.x));
    p.y = Math.max(r, Math.min(this.maze.rows - r, p.y));
  }

  updateSentry(s, dt) {
    let events = EVENT_NONE;
    const px = Math.floor(this.player.x);
    const py = Math.floor(this.player.y);
    const sx = Math.floor(s.x);
    const sy = Math.floor(s.y);
    const distCells = Math.hypot(s.x - this.player.x, s.y - this.player.y);
    s.alarmCool = Math.max(0, s.alarmCool - dt);
    // Sentries smell along corridors, not through stone: the chase starts
    // only when the corridor distance to the keeper is short.
    const corridor = distCells < 5.5 ? findPath(this.maze, sx, sy, px, py).length - 1 : 99;
    const sees = corridor <= 5 && this.player.invuln <= 0;
    if (sees && !s.chasing && s.alarmCool <= 0) {
      events |= EVENT_ALARM;
      s.alarmCool = 4;
      this.say('A sentry has your scent — break its line!');
    }
    s.chasing = sees || (s.chasing && corridor <= 8);
    s.repath -= dt;
    if (s.repath <= 0 || s.pathAt >= s.path.length) {
      s.repath = s.chasing ? 0.35 : 0.8;
      let target;
      if (s.chasing) {
        target = { x: px, y: py };
      } else {
        // Patrol: wander to a corridor a good walk away from home.
        const field = distanceField(this.maze, s.home.x, s.home.y);
        const options = [];
        for (let y = 0; y < this.maze.rows; y += 1) {
          for (let x = 0; x < this.maze.cols; x += 1) {
            const d = field[cellIndex(this.maze.cols, x, y)];
            if (d >= 5 && d <= 11) options.push({ x, y });
          }
        }
        target = options.length ? this.rng.pick(options) : s.home;
      }
      s.path = findPath(this.maze, sx, sy, target.x, target.y).slice(1);
      s.pathAt = 0;
    }
    const speed = s.speed * (s.chasing ? 1.35 : 1);
    let budget = speed * dt;
    while (budget > 0 && s.pathAt < s.path.length) {
      const node = s.path[s.pathAt];
      const tx = node.x + 0.5;
      const ty = node.y + 0.5;
      const dx = tx - s.x;
      const dy = ty - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.02) {
        s.pathAt += 1;
        continue;
      }
      const step = Math.min(budget, d);
      s.x += (dx / d) * step;
      s.y += (dy / d) * step;
      budget -= step;
      if (step >= d) s.pathAt += 1;
    }
    if (distCells < 0.52) events |= this.hurt('sentry');
    return events;
  }

  /**
   * Advance one tick. input = {x, y} desired direction (-1..1 each axis);
   * a zero input follows the mouse route if one is set.
   */
  update(dt, input) {
    if (this.over || this.won) return EVENT_NONE;
    let events = EVENT_NONE;
    this.levelTime += dt;
    this.totalTime += dt;
    this.messageTime = Math.max(0, this.messageTime - dt);
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.portalCool = Math.max(0, this.portalCool - dt);
    this.player.invuln = Math.max(0, this.player.invuln - dt);
    this.player.bumpCool = Math.max(0, this.player.bumpCool - dt);
    // Lantern oil burns down; ember shards and flasks feed it back.
    this.oil = Math.max(0, this.oil - dt / this.spec.oilSeconds);

    let ix = input.x;
    let iy = input.y;
    if (ix !== 0 || iy !== 0) this.autoPath = [];
    if (ix === 0 && iy === 0 && this.autoPath.length > 0) {
      const node = this.autoPath[0];
      const dx = node.x + 0.5 - this.player.x;
      const dy = node.y + 0.5 - this.player.y;
      if (Math.hypot(dx, dy) < 0.09) this.autoPath.shift();
      else if (Math.abs(dx) > Math.abs(dy)) ix = Math.sign(dx);
      else iy = Math.sign(dy);
    }
    const p = this.player;
    p.moving = ix !== 0 || iy !== 0;
    if (p.moving) {
      // Corridor assist: drift toward the lane centre on the cross axis so
      // turns feel instant instead of scraping the wall.
      const speed = PLAYER_SPEED * dt;
      const beforeX = p.x;
      const beforeY = p.y;
      if (ix !== 0) {
        const centreY = Math.floor(p.y) + 0.5;
        this.moveAxis(0, Math.max(-speed * 0.9, Math.min(speed * 0.9, centreY - p.y)));
        this.moveAxis(ix * speed, 0);
        p.faceX = ix;
        p.faceY = 0;
      } else {
        const centreX = Math.floor(p.x) + 0.5;
        this.moveAxis(Math.max(-speed * 0.9, Math.min(speed * 0.9, centreX - p.x)), 0);
        this.moveAxis(0, iy * speed);
        p.faceX = 0;
        p.faceY = iy;
      }
      p.walkPhase += dt * 11;
      const moved = Math.hypot(p.x - beforeX, p.y - beforeY);
      if (moved < speed * 0.25 && p.bumpCool <= 0) {
        events |= EVENT_BUMP;
        p.bumpCool = 0.35;
      }
    }
    const cell = { x: Math.floor(p.x), y: Math.floor(p.y) };
    if (cell.x !== this.lastCell.x || cell.y !== this.lastCell.y) {
      this.levelSteps += 1;
      this.totalSteps += 1;
      this.lastCell = cell;
      events |= EVENT_STEP;
      this.revealAround(cell.x, cell.y, this.lanternRadius());
    }

    for (const shard of this.shards) {
      if (!shard.taken && shard.x === cell.x && shard.y === cell.y) {
        shard.taken = true;
        this.shardsGot += 1;
        this.totalShards += 1;
        this.score += 50;
        this.oil = Math.min(1, this.oil + 0.09);
        this.burst(p.x, p.y, '#ffb340', 14, 1.5);
        events |= EVENT_SHARD;
      }
    }
    for (const key of this.keys) {
      if (!key.taken && key.x === cell.x && key.y === cell.y) {
        key.taken = true;
        this.keysHeld += 1;
        this.score += 150;
        this.burst(p.x, p.y, '#ffe27a', 20, 1.8);
        this.say(this.keysHeld >= this.spec.keys ? 'Gate unlocked — run for the light!' : 'Brass key! One more lock to open.');
        events |= EVENT_KEY;
        if (this.keysHeld >= this.spec.keys) events |= EVENT_UNLOCK;
      }
    }
    for (const flask of this.flasks) {
      if (!flask.taken && flask.x === cell.x && flask.y === cell.y) {
        flask.taken = true;
        this.oil = Math.min(1, this.oil + 0.45);
        this.score += 25;
        this.burst(p.x, p.y, '#7ae0ff', 14, 1.4);
        this.say('Lantern oil topped up.');
        events |= EVENT_OIL;
      }
    }
    if (this.portalCool <= 0) {
      for (const portal of this.portals) {
        if (portal.x === cell.x && portal.y === cell.y) {
          const other = this.portals[portal.pair];
          p.x = other.x + 0.5;
          p.y = other.y + 0.5;
          this.lastCell = { x: other.x, y: other.y };
          this.autoPath = [];
          this.portalCool = 1.2;
          this.burst(p.x, p.y, '#c792ff', 26, 2);
          this.revealAround(other.x, other.y, this.lanternRadius());
          this.say('The rune ring folds the corridor.');
          events |= EVENT_PORTAL;
          break;
        }
      }
    }
    for (const spike of this.spikes) {
      if (spike.x === cell.x && spike.y === cell.y && this.spikeUp(spike, this.levelTime)) {
        events |= this.hurt('spike');
        break;
      }
    }
    for (const s of this.sentries) events |= this.updateSentry(s, dt);

    for (const particle of this.particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += dt * 1.4;
    }
    this.particles = this.particles.filter((q) => q.age < q.life);

    const atExit = cell.x === this.exit.x && cell.y === this.exit.y;
    if (atExit && this.keysHeld >= this.spec.keys && !this.over) {
      const timeBonus = Math.max(0, Math.round((this.spec.parSeconds - this.levelTime) * 5));
      const mapBonus = Math.round(this.exploredFraction() * 200);
      this.score += 300 + timeBonus + mapBonus;
      this.lastClear = {
        depth: this.depth, time: this.levelTime, steps: this.levelSteps,
        shards: this.shardsGot, shardTotal: this.spec.shards,
        explored: this.exploredFraction(), timeBonus, mapBonus,
      };
      events |= EVENT_CLEAR;
      if (this.depth >= FINAL_DEPTH) {
        this.won = true;
      } else {
        this.loadLevel(this.depth + 1);
        this.say('Depth ' + this.depth + ' — the dark gets deeper.');
      }
    } else if (atExit && this.messageTime <= 0) {
      this.say('The gate is locked. Find ' + (this.spec.keys - this.keysHeld) + ' brass key' + (this.spec.keys - this.keysHeld > 1 ? 's' : '') + '.');
    }
    return events;
  }

  /** Compass target: nearest unheld key, else the exit gate. */
  objective() {
    let best = null;
    let bestD = Infinity;
    for (const key of this.keys) {
      if (key.taken) continue;
      const d = Math.hypot(key.x + 0.5 - this.player.x, key.y + 0.5 - this.player.y);
      if (d < bestD) {
        bestD = d;
        best = { x: key.x, y: key.y, kind: 'key' };
      }
    }
    return best || { x: this.exit.x, y: this.exit.y, kind: 'exit' };
  }
}
