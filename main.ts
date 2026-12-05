// StarLantern — the hand-in program for the make.fun
// best-space-exploration-game bounty.
//
// Node 22, standard library only. It copies this repository's game/
// and screenshots/ beside it into the output directory and writes
// output/dossier.json with the vendored make.fun library, so the
// scorer can check the entry exactly as it was handed in.
//
// In the grader the output directory is /output. Anywhere else,
// MAKEFUN_OUTPUT_DIR stands in for it:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty (from the kit's RULES.txt): the
// dossier text cap, at most 4 screenshots of at most 256 KiB each,
// game/ at most 993 entries and 48 MiB, paths at most 1000 bytes.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntry() {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
  const shots = join(repoRoot, 'screenshots');
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(shots)) cpSync(shots, join(outDir, 'screenshots'), { recursive: true });
}

copyEntry();

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, CAPS));
  console.log(`StarLantern handed in: ${outDir}/dossier.json written.`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  for (const line of listRefusals(outDir)) console.error(line);
  console.error(`dossier: ${err.message}`);
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of `dir`, one line each.
 * buildDossier stops at its first refusal; this scan reports them all,
 * so one local run shows everything to fix. It reads only directory
 * listings, file sizes and each screenshot's first bytes.
 */
function listRefusals(dir) {
  const found = [];
  const fmt = (n) => n.toLocaleString('en-US');

  const entriesUnder = (root) => {
    const files = [];
    let count = 0;
    let bytes = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop();
      let listing;
      try {
        listing = readdirSync(rel === '' ? root : join(root, rel), { withFileTypes: true });
      } catch {
        found.push(`dossier: ${rel === '' ? root : join(root, rel)} cannot be read`);
        continue;
      }
      for (const entry of listing) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        count++;
        if (Buffer.byteLength(path) > CAPS.game_path_max_bytes) {
          found.push(`dossier cap: ${path} is ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(CAPS.game_path_max_bytes)})`);
        }
        const st = lstatSync(join(root, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) {
          files.push({ path, bytes: st.size });
          bytes += st.size;
        } else {
          found.push(`dossier: ${path} is a link or special file (plain files only)`);
        }
      }
    }
    return { files, count, bytes };
  };

  const game = entriesUnder(join(dir, 'game'));
  if (game.count > CAPS.game_max_files) {
    found.push(`dossier cap: game/ has ${fmt(game.count)} entries (max ${fmt(CAPS.game_max_files)})`);
  }
  if (game.bytes > CAPS.game_max_bytes) {
    found.push(`dossier cap: game/ is ${fmt(game.bytes)} bytes (max ${fmt(CAPS.game_max_bytes)})`);
  }

  const shots = entriesUnder(join(dir, 'screenshots'));
  if (shots.count > CAPS.screenshots.max) {
    found.push(`dossier cap: screenshots/ has ${fmt(shots.count)} images (max ${fmt(CAPS.screenshots.max)})`);
  }
  for (const shot of shots.files) {
    if (shot.bytes > CAPS.screenshots.max_bytes) {
      found.push(`dossier cap: screenshots/${shot.path} is ${fmt(shot.bytes)} bytes (max ${fmt(CAPS.screenshots.max_bytes)})`);
    }
  }
  return found;
}
