// main.ts — Harbour Loop: Monsoon Grand Prix entrypoint.
// Copies game/ and screenshots/ into the output directory and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// It clears only the CONTENTS of the output directory, never the directory
// itself (the grader's /output is a mount point).

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The gate's caps for this bounty, from RULES.txt.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000
};

function clearContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTree(src: string, dest: string): void {
  if (!existsSync(src)) throw new Error(`main.ts: missing ${src}`);
  cpSync(src, dest, { recursive: true });
}

function main(): void {
  clearContents(OUT_DIR);
  copyTree(join(REPO_ROOT, 'game'), join(OUT_DIR, 'game'));
  copyTree(join(REPO_ROOT, 'screenshots'), join(OUT_DIR, 'screenshots'));
  const dossier = buildDossier(OUT_DIR, DOSSIER_CAPS);
  writeFileSync(join(OUT_DIR, 'dossier.json'), dossier);
  console.log(`wrote ${OUT_DIR}/dossier.json (${dossier.length} bytes)`);
}

main();
