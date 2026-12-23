// LOWTIDE — hand-in program for the make.fun bounty "Make the best kart racer game".
//
// The entry: an original 3D kart racer (raw WebGL, top-down fallback) on a tidal flat where the tide
// redraws the track every lap. Each course has a tide schedule (one water level per lap); sandbars become shortcuts on a
// low-tide lap and drown on a high-tide lap, road fords flood, wet sand slows, hard sand grips and
// the shallows spray and drift long. 3 courses, 6 karts with AI, 6 position-weighted items, three
// drift-charge tiers, a lap counter and a finish you can cross first. Plain ES modules under game/,
// no library, no network.
//
// This program copies game/ and screenshots/ (the cover first by name) into the output directory
// and writes dossier.json with the kit's vendored buildDossier. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty (RULES.txt, "The gate").
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function listShots(dir: string): string[] {
  return readdirSync(dir).filter((n) => !n.startsWith('.') && /\.(png|jpe?g)$/i.test(n)).sort();
}

function copyEntry(): void {
  mkdirSync(outDir, { recursive: true });
  for (const part of ['game', 'screenshots']) {
    rmSync(join(outDir, part), { recursive: true, force: true });
    cpSync(join(repo, part), join(outDir, part), { recursive: true });
  }
}

// Pixel size of a PNG (IHDR) or baseline/progressive JPEG (first SOFn marker), or null.
function imageSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    }
    i += 2 + len;
  }
  return null;
}

// The gate's screenshot rule: 3 to 4 images, each at most 256 KiB, long side <= 1280, short side >= 480.
function precheck(): string[] {
  const problems: string[] = [];
  const shots = listShots(join(repo, 'screenshots'));
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (3 to 4 needed)`);
  for (const name of shots) {
    const path = join(repo, 'screenshots', name);
    const bytes = statSync(path).size;
    if (bytes > CAPS.screenshots!.max_bytes!) problems.push(`screenshots/${name} is ${bytes} bytes (max 262144)`);
    const size = imageSize(readFileSync(path));
    if (!size) problems.push(`screenshots/${name} is not a readable PNG or JPEG`);
    else if (Math.max(size.w, size.h) > 1280 || Math.min(size.w, size.h) < 480) problems.push(`screenshots/${name} is ${size.w}x${size.h} (long side <= 1280, short side >= 480)`);
  }
  return problems;
}

// How much of the judge's 160 KiB source text the game uses, so a pass never silently truncates it.
function reportTextBudget(dossier: Uint8Array): void {
  const parsed = JSON.parse(Buffer.from(dossier).toString('utf8')) as { text?: string };
  const used = Buffer.byteLength(parsed.text ?? '');
  const share = ((used / CAPS.text_max_bytes!) * 100).toFixed(0);
  console.log(`main.ts: source text ${used} of ${CAPS.text_max_bytes} bytes (${share}%)${used >= CAPS.text_max_bytes! ? ' — TRUNCATED' : ''}`);
}

const problems = precheck();
if (problems.length > 0) {
  console.error(`main.ts: entry not handed in:\n  ${problems.join('\n  ')}`);
  process.exitCode = 1;
} else {
  copyEntry();
  try {
    const dossier = buildDossier(outDir, CAPS);
    writeFileSync(join(outDir, 'dossier.json'), dossier);
    console.log(`main.ts: LOWTIDE handed in to ${outDir} (dossier ${Buffer.byteLength(dossier)} bytes)`);
    reportTextBudget(dossier);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: buildDossier refused the entry: ${err.message}`);
    process.exitCode = 1;
  }
}
