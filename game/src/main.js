// Lantern Atlas — game state, movement, shades, tools and input.
// Explore five fogged mazes, collect the star shards that unlock each
// exit gate, and finish before your lantern oil burns away.

import {
  COMPASS_COST, FLARE_COST, LEVELS, PLAYER_SPEED, REVEAL_RADIUS,
  SCORE, SHADE_PENALTY, VIEW,
} from './config.js';
import {
  canMove, cellKey, farthestCell, generateMaze, mulberry32,
  openNeighbors, placeItems, shortestPath,
} from './maze.js';
import { BUTTONS, boardGeometry, drawGame } from './render.js';
import { isMuted, setMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const baseSeed = Number(params.get('seed') ?? 20261212) || 20261212;

const state = {
  screen: 'title',
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  start: { x: 0, y: 0 },
  exit: { x: 0, y: 0 },
  shards: [],
  flasks: [],
  shades: [],
  player: { x: 0, y: 0, cellX: 0, cellY: 0, target: null, moving: false, facing: 'right' },
  explored: new Set(),
  visited: new Set(),
  held: [],
  pathQueue: [],
  waypoint: null,
  compassPath: [],
  compassUntil: -1,
  flareUntil: -1,
  invulnerableUntil: -1,
  flashUntil: -1,
  time: 0,
  animTime: 0,
  levelTime: 0,
  totalTime: 0,
  steps: 0,
  levelSteps: 0,
  totalSteps: 0,
  score: 0,
  oil: 0,
  shardsCollected: 0,
  lastBonus: 0,
  nextLevelName: '',
  message: '',
  muted: false,
  best: Number(localStorage.getItem('lantern-atlas-best') ?? 0) || 0,
  shadeRand: mulberry32(baseSeed),
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function revealAround(cx, cy, radius = REVEAL_RADIUS) {
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y += 1) {
    for (let x = cx - r; x <= cx + r; x += 1) {
      if (!state.maze.at(x, y)) continue;
      if (Math.hypot(x - cx, y - cy) <= radius) {
        const key = cellKey(x, y);
        if (!state.explored.has(key)) {
          state.explored.add(key);
          if (state.screen === 'play') state.score += SCORE.exploreCell;
        }
      }
    }
  }
}

function startLevel(index, keepScore = true) {
  state.levelIndex = index;
  state.level = LEVELS[index];
  const seed = baseSeed + index * 7919;
  state.maze = generateMaze(state.level.cols, state.level.rows, seed, state.level.loops);
  state.start = { x: 0, y: state.level.rows - 1 };
  state.exit = farthestCell(state.maze, state.start);
  const items = placeItems(
    state.maze, state.start, state.exit,
    state.level.shards, state.level.flasks, seed,
  );
  state.shards = items.shards;
  state.flasks = items.flasks;
  state.shardsCollected = 0;
  state.player = {
    x: state.start.x, y: state.start.y,
    cellX: state.start.x, cellY: state.start.y,
    target: null, moving: false, facing: 'right',
  };
  state.explored = new Set();
  state.visited = new Set([cellKey(state.start.x, state.start.y)]);
  state.held = [];
  state.pathQueue = [];
  state.waypoint = null;
  state.compassPath = [];
  state.compassUntil = -1;
  state.flareUntil = -1;
  state.invulnerableUntil = -1;
  state.levelTime = 0;
  state.levelSteps = 0;
  state.oil = state.level.oil;
  if (!keepScore) {
    state.score = 0;
    state.time = 0;
    state.steps = 0;
    state.totalTime = 0;
    state.totalSteps = 0;
  }
  state.shadeRand = mulberry32(seed ^ 0x51ab);
  state.shades = [];
  for (let i = 0; i < state.level.shades; i += 1) {
    // Shades start far from the player, near the middle of the maze.
    let cell = state.exit;
    for (let tries = 0; tries < 60; tries += 1) {
      const candidate = state.maze.cells[Math.floor(state.shadeRand() * state.maze.cells.length)];
      const far = Math.abs(candidate.x - state.start.x) + Math.abs(candidate.y - state.start.y);
      if (far > state.level.cols * 0.7) { cell = candidate; break; }
    }
    state.shades.push({
      x: cell.x, y: cell.y, cellX: cell.x, cellY: cell.y,
      target: null, phase: i * 1.7, lastDir: null,
    });
  }
  revealAround(state.start.x, state.start.y);
  state.message = `${state.level.name}: find ${state.shards.length} shards ◆`;
  announce(`${state.level.name}. Find ${state.shards.length} star shards to unlock the exit.`);
}

function currentGoal() {
  const remaining = state.shards.filter((s) => !s.taken);
  if (remaining.length === 0) return state.exit;
  let best = remaining[0];
  let bestLen = Infinity;
  for (const shard of remaining) {
    const path = shortestPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, shard);
    if (path && path.length < bestLen) { bestLen = path.length; best = shard; }
  }
  return best;
}

function useFlare() {
  if (state.screen !== 'play') return;
  if (state.oil <= FLARE_COST + 2) { state.message = 'Not enough oil for a flare!'; sfx.bump(); return; }
  state.oil -= FLARE_COST;
  state.flareUntil = state.time + 4;
  revealAround(state.player.cellX, state.player.cellY, 5.2);
  state.message = 'Flare lit — the atlas drinks in the light.';
  sfx.flare();
}

function useCompass() {
  if (state.screen !== 'play') return;
  if (state.oil <= COMPASS_COST + 2) { state.message = 'Not enough oil for the compass!'; sfx.bump(); return; }
  const goal = currentGoal();
  const path = shortestPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, goal);
  if (!path || path.length === 0) { state.message = 'The compass needle spins…'; return; }
  state.oil -= COMPASS_COST;
  state.compassPath = path.slice(0, 12);
  state.compassUntil = state.time + 3.5;
  state.message = state.shardsCollected >= state.shards.length
    ? 'Compass thread: to the open gate!'
    : 'Compass thread: toward the nearest shard.';
  sfx.compass();
}

function tryStep(dirName) {
  const { cellX, cellY } = state.player;
  if (!canMove(state.maze, cellX, cellY, dirName)) return false;
  const delta = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dirName];
  state.player.target = { x: cellX + delta[0], y: cellY + delta[1] };
  state.player.facing = dirName;
  state.player.moving = true;
  return true;
}

function arriveAtCell(x, y) {
  state.player.cellX = x;
  state.player.cellY = y;
  state.steps += 1;
  state.levelSteps += 1;
  state.totalSteps += 1;
  state.visited.add(cellKey(x, y));
  revealAround(x, y, state.flareUntil > state.time ? 3.4 : REVEAL_RADIUS);
  sfx.step();

  for (const shard of state.shards) {
    if (!shard.taken && shard.x === x && shard.y === y) {
      shard.taken = true;
      state.shardsCollected += 1;
      state.score += SCORE.shard;
      if (state.shardsCollected >= state.shards.length) {
        state.message = 'All shards found — the exit gate is open! ⛩';
        announce('All shards collected. The exit gate is open.');
        sfx.unlock();
      } else {
        state.message = `Shard ◆ ${state.shardsCollected}/${state.shards.length} — the gate still sleeps.`;
        sfx.shard();
      }
    }
  }
  for (const flask of state.flasks) {
    if (!flask.taken && flask.x === x && flask.y === y) {
      flask.taken = true;
      state.oil = Math.min(state.level.oil + 30, state.oil + 20);
      state.score += SCORE.flask;
      state.message = 'Oil flask +20s — the lantern brightens.';
      sfx.flask();
    }
  }
  if (x === state.exit.x && y === state.exit.y) {
    if (state.shardsCollected >= state.shards.length) {
      levelClear();
    } else {
      state.message = `The gate is locked — ${state.shards.length - state.shardsCollected} shard(s) still missing.`;
      sfx.bump();
    }
  }
}

function levelClear() {
  state.lastBonus = Math.round(state.oil) * SCORE.oilSecond;
  state.score += SCORE.levelBase + state.lastBonus;
  state.best = Math.max(state.best, state.score);
  localStorage.setItem('lantern-atlas-best', String(state.best));
  state.pathQueue = [];
  state.waypoint = null;
  state.player.target = null;
  state.player.moving = false;
  if (state.levelIndex + 1 >= LEVELS.length) {
    state.screen = 'win';
    announce(`Atlas complete. Final score ${state.score}.`);
  } else {
    state.nextLevelName = LEVELS[state.levelIndex + 1].name;
    state.screen = 'clear';
    announce(`Level clear. Score ${state.score}.`);
  }
  sfx.clear();
}

function shadeHit() {
  state.oil -= SHADE_PENALTY;
  state.flashUntil = state.animTime + 0.35;
  state.invulnerableUntil = state.time + 2.5;
  state.player.x = state.start.x;
  state.player.y = state.start.y;
  state.player.cellX = state.start.x;
  state.player.cellY = state.start.y;
  state.player.target = null;
  state.player.moving = false;
  state.pathQueue = [];
  state.waypoint = null;
  state.message = `A shade stole ${SHADE_PENALTY}s of oil and hurled you back!`;
  announce('A shade caught you. Back to the maze entrance.');
  sfx.shadeHit();
}

function moveActor(actor, dt, speed) {
  if (!actor.target) return true;
  const dx = actor.target.x - actor.x;
  const dy = actor.target.y - actor.y;
  const dist = Math.hypot(dx, dy);
  const step = speed * dt;
  if (dist <= step) {
    actor.x = actor.target.x;
    actor.y = actor.target.y;
    const arrived = actor.target;
    actor.target = null;
    return arrived;
  }
  actor.x += (dx / dist) * step;
  actor.y += (dy / dist) * step;
  return null;
}

function updateShades(dt) {
  for (const shade of state.shades) {
    if (!shade.target) {
      const options = openNeighbors(state.maze, shade.cellX, shade.cellY);
      if (options.length === 0) continue;
      // Shades drift toward the lantern when it is near, else wander.
      const distToPlayer = Math.abs(shade.cellX - state.player.cellX)
        + Math.abs(shade.cellY - state.player.cellY);
      let choice;
      if (distToPlayer <= 6 && state.shadeRand() < 0.72) {
        const path = shortestPath(
          state.maze,
          { x: shade.cellX, y: shade.cellY },
          { x: state.player.cellX, y: state.player.cellY },
        );
        choice = path && path[0] ? path[0] : options[0];
      } else {
        const forward = options.filter((o) => o.dir !== shade.lastDir);
        choice = (forward.length > 0 ? forward : options)[
          Math.floor(state.shadeRand() * (forward.length > 0 ? forward.length : options.length))
        ];
      }
      shade.lastDir = { up: 'down', down: 'up', left: 'right', right: 'left' }[choice.dir] ?? null;
      shade.target = { x: choice.x, y: choice.y };
    }
    const arrived = moveActor(shade, dt, state.level.shadeSpeed);
    if (arrived && arrived !== true) {
      shade.cellX = arrived.x;
      shade.cellY = arrived.y;
    }
    const touching = Math.hypot(shade.x - state.player.x, shade.y - state.player.y) < 0.45;
    if (touching && state.invulnerableUntil <= state.time && state.screen === 'play') {
      shadeHit();
      return;
    }
  }
}

function update(dt) {
  state.animTime += dt;
  if (state.screen !== 'play') return;
  state.time += dt;
  state.levelTime += dt;
  state.totalTime += dt;
  state.oil -= dt;
  if (state.oil <= 0) {
    state.oil = 0;
    state.screen = 'out';
    state.best = Math.max(state.best, state.score);
    localStorage.setItem('lantern-atlas-best', String(state.best));
    announce('Your lantern oil ran out.');
    sfx.out();
    return;
  }

  if (!state.player.target) {
    let moved = false;
    if (state.pathQueue.length > 0) {
      const next = state.pathQueue[0];
      const dx = next.x - state.player.cellX;
      const dy = next.y - state.player.cellY;
      const dir = dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up';
      if (tryStep(dir)) { state.pathQueue.shift(); moved = true; } else state.pathQueue = [];
    }
    if (!moved && state.held.length > 0) {
      moved = tryStep(state.held[state.held.length - 1]);
      if (!moved && state.held.length > 1) moved = tryStep(state.held[state.held.length - 2]);
    }
    if (!moved) {
      state.player.moving = false;
      if (state.waypoint && state.pathQueue.length === 0) state.waypoint = null;
    }
  }
  const arrived = moveActor(state.player, dt, PLAYER_SPEED);
  if (arrived && arrived !== true) arriveAtCell(arrived.x, arrived.y);

  updateShades(dt);
}

function walkTo(cell) {
  if (state.screen !== 'play') return;
  const path = shortestPath(
    state.maze,
    { x: state.player.cellX, y: state.player.cellY },
    cell,
  );
  if (!path || path.length === 0) return;
  state.pathQueue = path;
  state.waypoint = cell;
  state.message = 'Walking to your marker — any key takes back control.';
}

function advanceScreen() {
  if (state.screen === 'title') {
    startLevel(0, false);
    state.screen = 'play';
  } else if (state.screen === 'clear') {
    startLevel(state.levelIndex + 1, true);
    state.screen = 'play';
  } else if (state.screen === 'win') {
    startLevel(0, false);
    state.screen = 'play';
  } else if (state.screen === 'out') {
    const scoreBefore = state.score;
    startLevel(state.levelIndex, true);
    state.score = Math.max(0, scoreBefore - 300);
    state.screen = 'play';
  } else if (state.screen === 'pause') {
    state.screen = 'play';
  }
}

const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  const dir = KEY_DIRS[event.code];
  if (dir) {
    if (state.screen === 'title') advanceScreen();
    state.pathQueue = [];
    state.waypoint = null;
    if (!state.held.includes(dir)) state.held.push(dir);
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') advanceScreen();
  else if (event.code === 'KeyF') useFlare();
  else if (event.code === 'KeyC') useCompass();
  else if (event.code === 'KeyM') toggleSound();
  else if (event.code === 'KeyP' || event.code === 'Escape') togglePause();
  else if (event.code === 'KeyR' && (state.screen === 'play' || state.screen === 'pause')) {
    startLevel(state.levelIndex, true);
    state.screen = 'play';
    state.message = 'Level restarted — fresh oil, same maze.';
  }
});

window.addEventListener('keyup', (event) => {
  const dir = KEY_DIRS[event.code];
  if (dir) state.held = state.held.filter((d) => d !== dir);
});

function togglePause() {
  if (state.screen === 'play') state.screen = 'pause';
  else if (state.screen === 'pause') state.screen = 'play';
}

function toggleSound() {
  state.muted = !isMuted();
  setMuted(state.muted);
  state.message = state.muted ? 'Sound off.' : 'Sound on.';
}

canvas.addEventListener('pointerdown', (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
  const y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
  for (const button of BUTTONS) {
    if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
      if (button.id === 'flare') useFlare();
      else if (button.id === 'compass') useCompass();
      else if (button.id === 'pause') togglePause();
      else if (button.id === 'sound') toggleSound();
      return;
    }
  }
  if (state.screen !== 'play') { advanceScreen(); return; }
  const geo = boardGeometry(state.level);
  const cellX = Math.floor((x - geo.x) / geo.cell);
  const cellY = Math.floor((y - geo.y) / geo.cell);
  if (state.maze.at(cellX, cellY)) walkTo({ x: cellX, y: cellY });
});

// ---- Screenshot staging (?shot=play|deep|clear|title) ----
// Each scene plays the real rules forward along real corridor paths, so
// the frame is what a genuine run looks like at that moment.
function simulateWalkTo(goal, maxSeconds = 90) {
  state.invulnerableUntil = state.time + maxSeconds + 10;
  const path = shortestPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, goal);
  if (!path) return;
  state.pathQueue = path;
  state.waypoint = goal;
  let elapsed = 0;
  while (state.screen === 'play' && elapsed < maxSeconds
    && (state.pathQueue.length > 0 || state.player.target)) {
    update(1 / 30);
    elapsed += 1 / 30;
    state.oil = Math.max(state.oil, 40); // staging keeps the lantern lit
  }
  state.waypoint = null;
}

function stageShot(name) {
  if (name === 'title') {
    startLevel(0, false);
    state.screen = 'title';
    return;
  }
  if (name === 'deep') {
    startLevel(2, false);
    state.screen = 'play';
    state.score = 2850;
    simulateWalkTo(state.shards[0]);
    simulateWalkTo(state.shards[1]);
    const goal = currentGoal();
    const path = shortestPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, goal);
    if (path && path.length > 6) simulateWalkTo(path[Math.floor(path.length * 0.45)]);
    useFlare();
    useCompass();
    state.oil = 74;
    state.message = 'Violet Undercroft: two shards down, shades closing in.';
    return;
  }
  if (name === 'clear') {
    startLevel(0, false);
    state.screen = 'play';
    for (const shard of [...state.shards]) simulateWalkTo({ x: shard.x, y: shard.y });
    simulateWalkTo(state.exit);
    return;
  }
  // Default 'play': mid-run on level 1, compass thread lit.
  startLevel(0, false);
  state.screen = 'play';
  simulateWalkTo(state.shards[0]);
  const goal = currentGoal();
  const path = shortestPath(state.maze, { x: state.player.cellX, y: state.player.cellY }, goal);
  if (path && path.length > 8) simulateWalkTo(path[Math.floor(path.length * 0.4)]);
  useCompass();
  state.oil = 82;
  state.message = 'Shard ◆ 1/3 — follow the compass thread.';
}

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

const shot = params.get('shot');
if (shot) {
  stageShot(shot);
  drawGame(ctx, state);
} else {
  startLevel(0, false);
  state.screen = 'title';
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    drawGame(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
