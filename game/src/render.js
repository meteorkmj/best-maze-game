// Canvas rendering: the fogged maze, the lantern glow, the atlas minimap
// that fills in as you explore, the HUD and every overlay screen.

import { BOARD, HEADER, PANEL, VIEW } from './config.js';
import { cellKey } from './maze.js';

export const BUTTONS = [
  { id: 'flare', label: 'Flare', key: 'F', x: PANEL.x + 18, y: 512, w: 140, h: 46 },
  { id: 'compass', label: 'Compass', key: 'C', x: PANEL.x + 170, y: 512, w: 140, h: 46 },
  { id: 'pause', label: 'Pause', key: 'P', x: PANEL.x + 18, y: 570, w: 140, h: 40 },
  { id: 'sound', label: 'Sound', key: 'M', x: PANEL.x + 170, y: 570, w: 140, h: 40 },
];

export function boardGeometry(level) {
  const cell = Math.min(BOARD.width / level.cols, BOARD.height / level.rows);
  const width = cell * level.cols;
  const height = cell * level.rows;
  return {
    cell,
    x: BOARD.x + (BOARD.width - width) / 2,
    y: BOARD.y + (BOARD.height - height) / 2,
    width,
    height,
  };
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

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function drawBackground(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, state.level.sky);
  grad.addColorStop(1, '#08141d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Deterministic starfield / dust.
  for (let i = 0; i < 130; i += 1) {
    const x = hash2(i, 7) * VIEW.width;
    const y = hash2(i, 13) * VIEW.height;
    ctx.globalAlpha = 0.12 + hash2(i, 21) * 0.3;
    ctx.fillStyle = '#cfe8ff';
    ctx.beginPath();
    ctx.arc(x, y, hash2(i, 31) * 1.6 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHeader(ctx, state) {
  ctx.fillStyle = 'rgba(6, 20, 30, 0.82)';
  roundRect(ctx, HEADER.x, HEADER.y, HEADER.width, HEADER.height, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 180, 84, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffb454';
  ctx.font = '700 30px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.fillText('🏮 Lantern Atlas', HEADER.x + 20, HEADER.y + 30);
  ctx.fillStyle = '#b8d4e3';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(`Level ${state.levelIndex + 1}/5 · ${state.level.name}`, HEADER.x + 20, HEADER.y + 56);

  const stats = [
    ['TIME', formatTime(state.time)],
    ['STEPS', String(state.steps)],
    ['SCORE', String(state.score)],
    ['SHARDS', `${state.shardsCollected}/${state.shards.length} ◆`],
  ];
  let x = HEADER.x + 360;
  for (const [label, value] of stats) {
    ctx.fillStyle = '#7fa8bd';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(label, x, HEADER.y + 20);
    ctx.fillStyle = '#f4f8fb';
    ctx.font = '700 27px system-ui, sans-serif';
    ctx.fillText(value, x, HEADER.y + 48);
    x += label === 'SHARDS' ? 150 : 132;
  }

  // Lantern oil bar — the run's clock and its stakes.
  const barX = HEADER.x + 930;
  const barW = 250;
  ctx.fillStyle = '#7fa8bd';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('LANTERN OIL', barX, HEADER.y + 20);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, barX, HEADER.y + 32, barW, 18, 9);
  ctx.fill();
  const frac = Math.max(0, Math.min(1, state.oil / state.level.oil));
  const oilGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  oilGrad.addColorStop(0, frac < 0.25 ? '#ff5d5d' : '#ff9f43');
  oilGrad.addColorStop(1, '#ffd166');
  ctx.fillStyle = oilGrad;
  if (frac > 0.01) {
    roundRect(ctx, barX, HEADER.y + 32, Math.max(18, barW * frac), 18, 9);
    ctx.fill();
  }
  ctx.fillStyle = '#10222e';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.ceil(state.oil)}s`, barX + barW / 2, HEADER.y + 42);
  ctx.textAlign = 'left';
}

function drawMaze(ctx, state) {
  const { level, maze } = state;
  const geo = boardGeometry(level);
  const { cell } = geo;
  const px = (cx) => geo.x + cx * cell;
  const py = (cy) => geo.y + cy * cell;

  ctx.fillStyle = 'rgba(4, 14, 22, 0.88)';
  roundRect(ctx, BOARD.x - 6, BOARD.y - 6, BOARD.width + 12, BOARD.height + 12, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 168, 189, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Floors: bright where the lantern has been, fog where it has not.
  for (const c of maze.cells) {
    const explored = state.explored.has(cellKey(c.x, c.y));
    const visited = state.visited.has(cellKey(c.x, c.y));
    if (!explored) {
      ctx.fillStyle = level.fog;
    } else {
      ctx.fillStyle = (c.x + c.y) % 2 === 0 ? level.floor : level.floorAlt;
    }
    ctx.fillRect(px(c.x), py(c.y), cell + 0.5, cell + 0.5);
    if (explored && hash2(c.x, c.y) > 0.72) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.arc(px(c.x) + cell * (0.25 + hash2(c.y, c.x) * 0.5), py(c.y) + cell * 0.62, cell * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    if (visited) {
      ctx.fillStyle = 'rgba(255, 209, 102, 0.5)';
      ctx.beginPath();
      ctx.arc(px(c.x) + cell / 2, py(c.y) + cell / 2, Math.max(2, cell * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Compass thread: the next stretch of corridor toward the goal.
  if (state.compassPath.length > 0 && state.compassUntil > state.time) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(3, cell * 0.14);
    ctx.lineCap = 'round';
    ctx.setLineDash([cell * 0.32, cell * 0.22]);
    ctx.beginPath();
    ctx.moveTo(px(state.player.x) + cell / 2, py(state.player.y) + cell / 2);
    for (const step of state.compassPath) ctx.lineTo(px(step.x) + cell / 2, py(step.y) + cell / 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Mouse waypoint marker.
  if (state.waypoint) {
    const wx = px(state.waypoint.x) + cell / 2;
    const wy = py(state.waypoint.y) + cell / 2;
    ctx.strokeStyle = '#7ef0d4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(wx, wy, cell * 0.3 + Math.sin(state.animTime * 6) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7ef0d4';
    ctx.beginPath();
    ctx.arc(wx, wy, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawExit(ctx, state, geo);
  for (const shard of state.shards) if (!shard.taken) drawShard(ctx, state, geo, shard);
  for (const flask of state.flasks) if (!flask.taken) drawFlask(ctx, state, geo, flask);

  // Walls as chunky rounded hedges/stone, dimmer inside the fog.
  ctx.lineCap = 'round';
  for (const c of maze.cells) {
    const explored = state.explored.has(cellKey(c.x, c.y));
    const segments = [];
    if (c.walls.n) segments.push([px(c.x), py(c.y), px(c.x + 1), py(c.y)]);
    if (c.walls.w) segments.push([px(c.x), py(c.y), px(c.x), py(c.y + 1)]);
    if (c.y === maze.rows - 1 && c.walls.s) segments.push([px(c.x), py(c.y + 1), px(c.x + 1), py(c.y + 1)]);
    if (c.x === maze.cols - 1 && c.walls.e) segments.push([px(c.x + 1), py(c.y), px(c.x + 1), py(c.y + 1)]);
    for (const [x1, y1, x2, y2] of segments) {
      ctx.strokeStyle = explored ? level.wall : 'rgba(90, 130, 150, 0.28)';
      ctx.lineWidth = Math.max(5, cell * 0.24);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (explored) {
        ctx.strokeStyle = level.wallTop;
        ctx.lineWidth = Math.max(2, cell * 0.09);
        ctx.beginPath(); ctx.moveTo(x1, y1 - cell * 0.045); ctx.lineTo(x2, y2 - cell * 0.045); ctx.stroke();
      }
    }
  }

  for (const shade of state.shades) drawShade(ctx, state, geo, shade);
  drawPlayer(ctx, state, geo);

  // Lantern glow over everything nearby.
  const gx = px(state.player.x) + cell / 2;
  const gy = py(state.player.y) + cell / 2;
  const radius = cell * (state.flareUntil > state.time ? 6.2 : 3.4);
  const glow = ctx.createRadialGradient(gx, gy, cell * 0.3, gx, gy, radius);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.34)');
  glow.addColorStop(0.55, 'rgba(255, 160, 70, 0.13)');
  glow.addColorStop(1, 'rgba(255, 160, 70, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(geo.x, geo.y, geo.width, geo.height);

  if (state.flashUntil > state.animTime) {
    ctx.fillStyle = 'rgba(255, 70, 70, 0.16)';
    ctx.fillRect(geo.x, geo.y, geo.width, geo.height);
  }
  return geo;
}

function drawExit(ctx, state, geo) {
  const { cell } = geo;
  const cx = geo.x + state.exit.x * cell + cell / 2;
  const cy = geo.y + state.exit.y * cell + cell / 2;
  const unlocked = state.shardsCollected >= state.shards.length;
  const pulse = 1 + Math.sin(state.animTime * 4) * 0.08;
  // Beacon: the exit is always findable, even through fog.
  const beacon = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.7);
  beacon.addColorStop(0, unlocked ? 'rgba(126, 240, 212, 0.55)' : 'rgba(255, 107, 107, 0.4)');
  beacon.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = beacon;
  ctx.fillRect(cx - cell * 1.7, cy - cell * 1.7, cell * 3.4, cell * 3.4);
  ctx.strokeStyle = unlocked ? '#7ef0d4' : '#ff6b6b';
  ctx.lineWidth = Math.max(3, cell * 0.11);
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.36 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = unlocked ? 'rgba(126,240,212,0.55)' : 'rgba(255,107,107,0.5)';
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.24 * pulse, state.animTime * 1.6, state.animTime * 1.6 + Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.max(13, cell * 0.42)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unlocked ? '⛩' : '🔒', cx, cy + 1);
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = unlocked ? '#7ef0d4' : '#ffb3b3';
  ctx.fillText('EXIT', cx, cy + cell * 0.58);
  ctx.textAlign = 'left';
}

function drawShard(ctx, state, geo, shard) {
  const { cell } = geo;
  const explored = state.explored.has(cellKey(shard.x, shard.y));
  const cx = geo.x + shard.x * cell + cell / 2;
  const cy = geo.y + shard.y * cell + cell / 2 + Math.sin(state.animTime * 3 + shard.x) * cell * 0.05;
  const r = cell * 0.3;
  ctx.save();
  ctx.globalAlpha = explored ? 1 : 0.45;
  ctx.translate(cx, cy);
  ctx.rotate(Math.sin(state.animTime * 2 + shard.y) * 0.25);
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, '#a5f3fc');
  grad.addColorStop(1, '#22d3ee');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ecfeff';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawFlask(ctx, state, geo, flask) {
  const { cell } = geo;
  if (!state.explored.has(cellKey(flask.x, flask.y))) return;
  const cx = geo.x + flask.x * cell + cell / 2;
  const cy = geo.y + flask.y * cell + cell / 2;
  ctx.fillStyle = '#f59e0b';
  roundRect(ctx, cx - cell * 0.16, cy - cell * 0.05, cell * 0.32, cell * 0.36, cell * 0.1);
  ctx.fill();
  ctx.fillStyle = '#92400e';
  ctx.fillRect(cx - cell * 0.07, cy - cell * 0.24, cell * 0.14, cell * 0.2);
  ctx.fillStyle = '#fff7ed';
  ctx.font = `700 ${Math.max(11, cell * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+', cx, cy + cell * 0.13);
  ctx.textAlign = 'left';
}

function drawShade(ctx, state, geo, shade) {
  const { cell } = geo;
  const explored = state.explored.has(cellKey(Math.round(shade.x), Math.round(shade.y)));
  if (!explored && state.flareUntil <= state.time) return;
  const cx = geo.x + shade.x * cell + cell / 2;
  const cy = geo.y + shade.y * cell + cell / 2 + Math.sin(state.animTime * 5 + shade.phase) * cell * 0.05;
  const r = cell * 0.34;
  ctx.fillStyle = 'rgba(30, 16, 54, 0.92)';
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.25, r, Math.PI, 0);
  ctx.lineTo(cx + r, cy + r * 0.85);
  for (let i = 1; i <= 4; i += 1) {
    const x = cx + r - (i * 2 * r) / 4;
    ctx.lineTo(x + r / 4, cy + r * 0.55);
    ctx.lineTo(x, cy + r * 0.85);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#fda4af';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * r * 0.36, cy - r * 0.28, Math.max(2, cell * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, state, geo) {
  const { cell } = geo;
  const cx = geo.x + state.player.x * cell + cell / 2;
  const cy = geo.y + state.player.y * cell + cell / 2;
  const bob = state.player.moving ? Math.abs(Math.sin(state.animTime * 14)) * cell * 0.05 : 0;
  const blink = state.invulnerableUntil > state.time && Math.floor(state.animTime * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Cloak
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.42 - bob);
  ctx.quadraticCurveTo(cx + cell * 0.38, cy + cell * 0.05, cx + cell * 0.3, cy + cell * 0.42);
  ctx.lineTo(cx - cell * 0.3, cy + cell * 0.42);
  ctx.quadraticCurveTo(cx - cell * 0.38, cy + cell * 0.05, cx, cy - cell * 0.42 - bob);
  ctx.fill();
  // Hood and face
  ctx.fillStyle = '#f6c177';
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.16 - bob, cell * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9a3412';
  ctx.lineWidth = Math.max(2.5, cell * 0.09);
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.16 - bob, cell * 0.27, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  ctx.fillStyle = '#2b2118';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * cell * 0.08, cy - cell * 0.16 - bob, Math.max(1.6, cell * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
  // Lantern in hand
  const lx = cx + cell * 0.36;
  const ly = cy + cell * 0.12 - bob;
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx + cell * 0.16, cy + cell * 0.02); ctx.lineTo(lx, ly - cell * 0.14); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, lx - cell * 0.11, ly - cell * 0.14, cell * 0.22, cell * 0.3, 4);
  ctx.fill();
  ctx.strokeStyle = '#92400e';
  ctx.stroke();
  ctx.restore();
}

function drawPanel(ctx, state) {
  ctx.fillStyle = 'rgba(6, 20, 30, 0.86)';
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.width, PANEL.height, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127, 168, 189, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const exploredPct = Math.round((state.explored.size / state.maze.cells.length) * 100);
  ctx.fillStyle = '#ffb454';
  ctx.font = '700 19px Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('🗺  ATLAS', PANEL.x + 18, PANEL.y + 26);
  ctx.fillStyle = '#b8d4e3';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`map fills as you explore · ${exploredPct}%`, PANEL.x + 18, PANEL.y + 50);

  drawMinimap(ctx, state);

  const unlocked = state.shardsCollected >= state.shards.length;
  ctx.fillStyle = '#f4f8fb';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(unlocked ? 'Exit is open — run for the gate!' : `Find ${state.shards.length - state.shardsCollected} more star shard${state.shards.length - state.shardsCollected === 1 ? '' : 's'} ◆`, PANEL.x + 18, 452);
  ctx.fillStyle = '#b8d4e3';
  ctx.font = '14.5px system-ui, sans-serif';
  const lines = unlocked
    ? ['The portal glows teal. Shades still', 'hunt — a touch costs 12s of oil.']
    : ['Shards unlock the exit. Oil flasks', 'refill your lantern. Mind the shades.'];
  lines.forEach((line, i) => ctx.fillText(line, PANEL.x + 18, 476 + i * 20));

  for (const button of BUTTONS) drawButton(ctx, state, button);

  ctx.fillStyle = '#8fb4c7';
  ctx.font = '13.5px system-ui, sans-serif';
  const help = [
    'Move  WASD / arrows · click a cell to walk',
    'F flare (8 oil) · C compass thread (5 oil)',
    'P pause · R restart level · M sound',
  ];
  help.forEach((line, i) => ctx.fillText(line, PANEL.x + 18, 642 + i * 21));
  if (state.message) {
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 14px system-ui, sans-serif';
    const words = state.message.split(' ');
    const lines = [''];
    for (const word of words) {
      const trial = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (ctx.measureText(trial).width > PANEL.width - 36 && lines.length < 2) lines.push(word);
      else lines[lines.length - 1] = trial;
    }
    lines.forEach((line, i) => ctx.fillText(line, PANEL.x + 18, 706 + i * 18));
  }
}

function drawButton(ctx, state, button) {
  const active = (button.id === 'flare' && state.flareUntil > state.time)
    || (button.id === 'compass' && state.compassUntil > state.time)
    || (button.id === 'sound' && !state.muted);
  ctx.fillStyle = active ? 'rgba(255, 180, 84, 0.28)' : 'rgba(255,255,255,0.07)';
  roundRect(ctx, button.x, button.y, button.w, button.h, 12);
  ctx.fill();
  ctx.strokeStyle = active ? '#ffb454' : 'rgba(127,168,189,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#f4f8fb';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const suffix = button.id === 'flare' ? ' · 8 oil' : button.id === 'compass' ? ' · 5 oil' : ` · ${button.key}`;
  ctx.fillText(`${button.label}${suffix}`, button.x + button.w / 2, button.y + button.h / 2);
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, state) {
  const mapX = PANEL.x + 18;
  const mapY = PANEL.y + 66;
  const mapW = PANEL.width - 36;
  const mapH = 238;
  ctx.fillStyle = '#f3e5c3';
  roundRect(ctx, mapX - 6, mapY - 6, mapW + 12, mapH + 12, 12);
  ctx.fill();
  const cell = Math.min(mapW / state.level.cols, mapH / state.level.rows);
  const ox = mapX + (mapW - cell * state.level.cols) / 2;
  const oy = mapY + (mapH - cell * state.level.rows) / 2;
  for (const c of state.maze.cells) {
    const explored = state.explored.has(cellKey(c.x, c.y));
    ctx.fillStyle = explored ? '#fff8e6' : '#d9c9a3';
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell + 0.4, cell + 0.4);
    if (!explored) continue;
    ctx.strokeStyle = '#7c5a36';
    ctx.lineWidth = Math.max(1.2, cell * 0.14);
    ctx.beginPath();
    if (c.walls.n) { ctx.moveTo(ox + c.x * cell, oy + c.y * cell); ctx.lineTo(ox + (c.x + 1) * cell, oy + c.y * cell); }
    if (c.walls.w) { ctx.moveTo(ox + c.x * cell, oy + c.y * cell); ctx.lineTo(ox + c.x * cell, oy + (c.y + 1) * cell); }
    if (c.y === state.maze.rows - 1 && c.walls.s) { ctx.moveTo(ox + c.x * cell, oy + (c.y + 1) * cell); ctx.lineTo(ox + (c.x + 1) * cell, oy + (c.y + 1) * cell); }
    if (c.x === state.maze.cols - 1 && c.walls.e) { ctx.moveTo(ox + (c.x + 1) * cell, oy + c.y * cell); ctx.lineTo(ox + (c.x + 1) * cell, oy + (c.y + 1) * cell); }
    ctx.stroke();
  }
  const dot = (x, y, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + x * cell + cell / 2, oy + y * cell + cell / 2, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const shard of state.shards) {
    if (!shard.taken && state.explored.has(cellKey(shard.x, shard.y))) dot(shard.x, shard.y, '#0891b2', Math.max(2.6, cell * 0.24));
  }
  dot(state.exit.x, state.exit.y, state.shardsCollected >= state.shards.length ? '#0d9488' : '#dc2626', Math.max(3.4, cell * 0.3));
  dot(state.player.x, state.player.y, '#e4572e', Math.max(3.6, cell * 0.32));
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ox + state.player.x * cell + cell / 2, oy + state.player.y * cell + cell / 2, Math.max(5, cell * 0.45), 0, Math.PI * 2);
  ctx.stroke();
}

function overlayPanel(ctx, title, lines, footer) {
  ctx.fillStyle = 'rgba(4, 12, 20, 0.55)';
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.width, BOARD.height);
  const w = 620;
  const h = 330;
  const x = BOARD.x + (BOARD.width - w) / 2;
  const y = BOARD.y + (BOARD.height - h) / 2;
  ctx.fillStyle = 'rgba(8, 28, 42, 0.96)';
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = '#ffb454';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffb454';
  ctx.font = '700 44px Georgia, serif';
  ctx.fillText(title, x + w / 2, y + 58);
  ctx.fillStyle = '#e6f2f8';
  ctx.font = '19px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, x + w / 2, y + 118 + i * 30));
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(footer, x + w / 2, y + h - 42);
  ctx.textAlign = 'left';
}

function drawOverlay(ctx, state) {
  if (state.screen === 'title') {
    overlayPanel(ctx, '🏮 Lantern Atlas', [
      'Five fogged mazes. One lantern. A map you draw by walking.',
      'Collect every star shard ◆ to unlock the exit gate.',
      'Oil burns down as you explore — flasks refill it,',
      'flares and compass threads spend it, shades steal it.',
      'Move with WASD / arrows, or click a cell to walk there.',
    ], 'Press ENTER or click to begin');
  } else if (state.screen === 'clear') {
    overlayPanel(ctx, 'Level Clear! ⛩', [
      `${state.level.name} mapped in ${formatTime(state.levelTime)} · ${state.levelSteps} steps`,
      `Explored ${Math.round((state.explored.size / state.maze.cells.length) * 100)}% of the maze`,
      `Oil bonus +${state.lastBonus} · Score ${state.score}`,
      state.levelIndex + 1 < 5 ? `Next: ${state.nextLevelName} — bigger, darker, hungrier.` : '',
    ], 'Press ENTER for the next maze');
  } else if (state.screen === 'win') {
    overlayPanel(ctx, 'Atlas Complete! 🗺', [
      'All five mazes mapped, every gate opened.',
      `Final score ${state.score} · Total time ${formatTime(state.totalTime)}`,
      `Total steps ${state.totalSteps} · Best score ${state.best}`,
      'The cartographer’s vault is yours.',
    ], 'Press ENTER to play again');
  } else if (state.screen === 'out') {
    overlayPanel(ctx, 'The Lantern Dies…', [
      'Your oil ran out in the dark.',
      `Score ${state.score} · Reached level ${state.levelIndex + 1}`,
      'Flares are dear. Compass threads are cheaper.',
      'Flasks glow amber — detour for them early.',
    ], 'Press ENTER to retry this maze');
  } else if (state.screen === 'pause') {
    overlayPanel(ctx, 'Paused', [
      'The lantern waits. The shades do not.',
      `Time ${formatTime(state.time)} · Steps ${state.steps} · Score ${state.score}`,
    ], 'Press P or ENTER to resume');
  }
}

export function drawGame(ctx, state) {
  drawBackground(ctx, state);
  drawHeader(ctx, state);
  drawMaze(ctx, state);
  drawPanel(ctx, state);
  drawOverlay(ctx, state);
  ctx.fillStyle = 'rgba(184, 212, 227, 0.75)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Lantern Atlas — explore, collect the shards, unlock the gate, beat the oil.', 34, 762);
  ctx.textAlign = 'right';
  ctx.fillText(state.muted ? 'sound off (M)' : 'sound on (M)', 1246, 762);
  ctx.textAlign = 'left';
}
