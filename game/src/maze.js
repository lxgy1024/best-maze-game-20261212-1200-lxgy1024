// Maze generation and pathfinding. A maze is a grid of cells; each cell holds a
// wall bitmask (N=1, E=2, S=4, W=8). Generation carves a spanning tree with an
// iterative recursive-backtracker, then knocks out extra walls ("braiding") so
// the labyrinth has loops: a wrong turn costs time and oil, not the whole run,
// and a sentry can be shaken off around a ring corridor.

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S, name: 'north' },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W, name: 'east' },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N, name: 'south' },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E, name: 'west' },
];

export function cellIndex(cols, x, y) {
  return y * cols + x;
}

export function generateMaze(cols, rows, rng, braidChance) {
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[cellIndex(cols, nx, ny)]) options.push(d);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const d = rng.pick(options);
    const nx = cur.x + d.dx;
    const ny = cur.y + d.dy;
    walls[cellIndex(cols, cur.x, cur.y)] &= ~d.wall;
    walls[cellIndex(cols, nx, ny)] &= ~d.opposite;
    visited[cellIndex(cols, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  // Braid: open some dead ends into loops so routes can be re-planned.
  let loops = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const i = cellIndex(cols, x, y);
      const open = 4 - popcount(walls[i]);
      if (open !== 1 || !rng.chance(braidChance)) continue;
      const closed = DIRS.filter((d) => {
        const nx = x + d.dx;
        const ny = y + d.dy;
        return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[i] & d.wall) !== 0;
      });
      if (closed.length === 0) continue;
      const d = rng.pick(closed);
      walls[i] &= ~d.wall;
      walls[cellIndex(cols, x + d.dx, y + d.dy)] &= ~d.opposite;
      loops += 1;
    }
  }
  return { cols, rows, walls, loops };
}

function popcount(n) {
  let c = 0;
  let v = n;
  while (v) {
    c += v & 1;
    v >>= 1;
  }
  return c;
}

export function hasWall(maze, x, y, wall) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return true;
  return (maze.walls[cellIndex(maze.cols, x, y)] & wall) !== 0;
}

/** Open neighbours of a cell, as {x, y, dir} in compass order. */
export function openNeighbours(maze, x, y) {
  const out = [];
  for (const d of DIRS) {
    if (!hasWall(maze, x, y, d.wall)) out.push({ x: x + d.dx, y: y + d.dy, dir: d });
  }
  return out;
}

/** Breadth-first distance field from (sx, sy); -1 where unreachable. */
export function distanceField(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[cellIndex(maze.cols, sx, sy)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const cd = dist[cellIndex(maze.cols, cur.x, cur.y)];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze.cols, n.x, n.y);
      if (dist[i] === -1) {
        dist[i] = cd + 1;
        queue.push(n);
      }
    }
  }
  return dist;
}

/** Shortest cell path from (sx, sy) to (tx, ty), inclusive; [] if none. */
export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [{ x: sx, y: sy }];
  prev[cellIndex(maze.cols, sx, sy)] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    for (const n of openNeighbours(maze, cur.x, cur.y)) {
      const i = cellIndex(maze.cols, n.x, n.y);
      if (prev[i] !== -2) continue;
      prev[i] = cellIndex(maze.cols, cur.x, cur.y);
      if (n.x === tx && n.y === ty) {
        const path = [];
        let at = i;
        while (at !== -1) {
          path.push({ x: at % maze.cols, y: Math.floor(at / maze.cols) });
          at = prev[at];
        }
        return path.reverse();
      }
      queue.push(n);
    }
  }
  return [];
}

/** The reachable cell farthest (by corridor distance) from (sx, sy). */
export function farthestCell(maze, sx, sy) {
  const dist = distanceField(maze, sx, sy);
  let best = { x: sx, y: sy, dist: 0 };
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const d = dist[cellIndex(maze.cols, x, y)];
      if (d > best.dist) best = { x, y, dist: d };
    }
  }
  return best;
}

/** Dead-end cells (one opening), best hiding spots for keys and shards. */
export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (popcount(maze.walls[cellIndex(maze.cols, x, y)]) === 3) out.push({ x, y });
    }
  }
  return out;
}
