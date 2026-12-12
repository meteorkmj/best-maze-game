// Seeded maze generation, pathfinding and fair item placement.
// A recursive-backtracker maze (always solvable) with a few extra loops
// knocked through, so a wrong turn is a detour rather than a dead stop.

export const DIRS = [
  { name: 'up', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'right', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'down', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'left', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellKey(x, y) { return `${x},${y}`; }

export function generateMaze(cols, rows, seed, loops) {
  const rand = mulberry32(seed);
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const stack = [at(0, rows - 1)];
  stack[0].seen = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: at(current.x + dir.dx, current.y + dir.dy) }))
      .filter(({ next }) => next && !next.seen);
    if (options.length === 0) { stack.pop(); continue; }
    const { dir, next } = options[Math.floor(rand() * options.length)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.seen = true;
    stack.push(next);
  }
  // Knock through a few extra walls: loops reward explorers with shortcuts.
  let opened = 0;
  let guard = 0;
  while (opened < loops && guard < loops * 40) {
    guard += 1;
    const cell = cells[Math.floor(rand() * cells.length)];
    const dir = DIRS[Math.floor(rand() * DIRS.length)];
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    if (next && cell.walls[dir.wall]) {
      cell.walls[dir.wall] = false;
      next.walls[dir.opposite] = false;
      opened += 1;
    }
  }
  return { cols, rows, cells, at };
}

export function openNeighbors(maze, x, y) {
  const cell = maze.at(x, y);
  if (!cell) return [];
  return DIRS
    .filter((dir) => !cell.walls[dir.wall])
    .map((dir) => ({ x: x + dir.dx, y: y + dir.dy, dir: dir.name }));
}

export function canMove(maze, x, y, dirName) {
  return openNeighbors(maze, x, y).some((n) => n.dir === dirName);
}

/** Breadth-first shortest path; returns cells after the start, or null. */
export function shortestPath(maze, start, goal) {
  const prev = new Map([[cellKey(start.x, start.y), null]]);
  const queue = [{ x: start.x, y: start.y }];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === goal.x && current.y === goal.y) {
      const path = [];
      let key = cellKey(current.x, current.y);
      while (prev.get(key)) {
        const [x, y] = key.split(',').map(Number);
        path.unshift({ x, y });
        key = prev.get(key);
      }
      return path;
    }
    for (const next of openNeighbors(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (!prev.has(key)) {
        prev.set(key, cellKey(current.x, current.y));
        queue.push(next);
      }
    }
  }
  return null;
}

export function distancesFrom(maze, start) {
  const dist = new Map([[cellKey(start.x, start.y), 0]]);
  const queue = [{ x: start.x, y: start.y }];
  while (queue.length > 0) {
    const current = queue.shift();
    const d = dist.get(cellKey(current.x, current.y));
    for (const next of openNeighbors(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) { dist.set(key, d + 1); queue.push(next); }
    }
  }
  return dist;
}

/**
 * Place shards and oil flasks on cells that are far from the start and far
 * from each other, so collecting them means genuinely reading the maze.
 */
export function placeItems(maze, start, exit, shardCount, flaskCount, seed) {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const fromStart = distancesFrom(maze, start);
  const taken = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y)]);
  const pick = (minDist) => {
    let best = null;
    let bestScore = -1;
    for (const cell of maze.cells) {
      const key = cellKey(cell.x, cell.y);
      if (taken.has(key)) continue;
      const d = fromStart.get(key) ?? 0;
      if (d < minDist) continue;
      let nearestTaken = Infinity;
      for (const other of taken) {
        const [ox, oy] = other.split(',').map(Number);
        nearestTaken = Math.min(nearestTaken, Math.abs(ox - cell.x) + Math.abs(oy - cell.y));
      }
      const score = nearestTaken * 2 + d * 0.35 + rand() * 3;
      if (score > bestScore) { bestScore = score; best = cell; }
    }
    if (best) taken.add(cellKey(best.x, best.y));
    return best ? { x: best.x, y: best.y } : null;
  };
  const shards = [];
  for (let i = 0; i < shardCount; i += 1) {
    const cell = pick(Math.floor(maze.cols * 0.55));
    if (cell) shards.push({ ...cell, taken: false });
  }
  const flasks = [];
  for (let i = 0; i < flaskCount; i += 1) {
    const cell = pick(4);
    if (cell) flasks.push({ ...cell, taken: false });
  }
  return { shards, flasks };
}

/** The cell farthest (by corridor distance) from the start: the exit. */
export function farthestCell(maze, start) {
  const dist = distancesFrom(maze, start);
  let best = start;
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist.get(cellKey(cell.x, cell.y)) ?? 0;
    if (d > bestDist) { bestDist = d; best = { x: cell.x, y: cell.y }; }
  }
  return best;
}
