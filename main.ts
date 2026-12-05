// main.ts — the entry program for "Pale Signal — Survey of the Kestrel Reach".
// Node 22, standard library only. It copies game/ and screenshots/ from this
// repository into the output directory and writes the dossier buildDossier
// derives from them, so the hand-in is exactly what the scorer re-derives.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
//
// Trust nothing twice: the program wipes the output directory first (a stale
// file from an earlier run must never ride along), then, after writing
// dossier.json, it re-derives a fresh dossier from the output tree and
// compares the two byte for byte. It also re-checks the screenshot caps
// itself — at most 4 shots, each at most 256 KiB — and refuses to report
// success when either check fails.

import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The dossier must be byte for byte what the kit library writes from the
// handed-in files, under the bounty's caps: 160 KiB of source text, at most
// 4 screenshots of 256 KiB each, at most 993 game entries and 48 MiB of game.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Start from a clean slate: remove any previous output so nothing stale
// can survive into this hand-in.
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// Copy the playable game and the maker's screenshots, whole and unchanged.
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, caps);
writeFileSync(join(outDir, 'dossier.json'), dossier);

// --- Re-verification, on the finished output, before reporting success ---
// 1. Re-derive a fresh dossier from the output tree and compare bytes.
const fresh = buildDossier(outDir, caps);
const written = readFileSync(join(outDir, 'dossier.json'));
if (!written.equals(fresh)) {
  console.error('main.ts: dossier.json does not match a fresh buildDossier — refusing to report success');
  process.exitCode = 1;
} else {
  // 2. Screenshot caps, checked directly against the files on disk.
  const shotDir = join(outDir, 'screenshots');
  const shots = readdirSync(shotDir).filter((n) => !n.startsWith('.')).sort();
  const problems: string[] = [];
  if (shots.length > caps.screenshots.max) {
    problems.push(`${shots.length} screenshots (max ${caps.screenshots.max})`);
  }
  for (const name of shots) {
    const size = statSync(join(shotDir, name)).size;
    if (size > caps.screenshots.max_bytes) {
      problems.push(`${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
    }
  }
  if (problems.length > 0) {
    console.error(`main.ts: screenshot cap check failed: ${problems.join('; ')}`);
    process.exitCode = 1;
  } else {
    // A short, deterministic summary on stdout so a builder can see what
    // was handed in without opening the dossier.
    console.log(
      `pale-signal: wrote ${outDir} (dossier.json ${dossier.length} bytes, ` +
      `${shots.length} screenshots verified, fresh dossier identical)`,
    );
  }
}

