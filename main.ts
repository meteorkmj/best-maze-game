// Lantern Atlas hand-in program (Node 22, standard library only).
// Entry for make.fun "Make the best maze game"
// (best-maze-game-20261212-1200), packaged 2026-12-12.
// Copies game/ and screenshots/ beside this file into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes dossier.json with
// the kit's vendored buildDossier, exactly as the gate rebuilds it.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: at most 4 screenshots of 256 KiB, at most 993
// entries and 48 MiB under game/, paths up to 1000 bytes, and the
// dossier source text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  console.error(`main.ts: no dossier.json written: ${(err as Error).message}`);
  process.exitCode = 1;
}
