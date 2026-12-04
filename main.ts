// Starfall Survey — the entrypoint (Node 22, standard library only).
// Hands the game in: copies this repository's game/ and screenshots/ into
// /output (or MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with the vendored make.fun library, which the judge
// reads. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, closeSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces: the dossier text budget plus the hard limits
// on screenshots and on the game tree. Anything over them is refused here
// with a readable report instead of silently shipping a bad entry.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

// Files under a directory, at any depth, counted the way the dossier counts them.
function countFiles(dir: string): number {
  let n = 0;
  const stack: string[] = [dir];
  while (stack.length > 0) {
    const cur = stack.pop() as string;
    for (const e of readdirSync(cur, { withFileTypes: true })) {
      if (e.isDirectory()) stack.push(join(cur, e.name));
      else if (e.isFile()) n += 1;
    }
  }
  return n;
}

function listDir(path: string, label: string, problems: string[]): Array<{ name: string; isFile: boolean; isDirectory: boolean }> {
  try {
    return readdirSync(path, { withFileTypes: true }).map((e) => ({ name: e.name, isFile: e.isFile(), isDirectory: e.isDirectory() }));
  } catch {
    problems.push(`dossier: ${label} cannot be read`);
    return [];
  }
}

const fmt = (n: number): string => n.toLocaleString('en-US');

// Every refusal buildDossier could raise for this output, collected in one
// pass instead of stopping at the first: caps on counts, bytes and paths,
// the game page, and the screenshots' names, sizes and magic bytes.
function collectRefusals(dir: string, limits: DossierCaps): string[] {
  const problems: string[] = [];

  const gameDir = join(dir, 'game');
  const maxGameEntries = limits.game_max_files ?? Infinity;
  const maxGameBytes = limits.game_max_bytes ?? Infinity;
  const maxPathBytes = limits.game_path_max_bytes ?? 1000;
  if (!isDir(gameDir)) {
    problems.push('dossier: game/ is missing or not a directory (it holds the static game, index.html at its root)');
  } else {
    let entries = 0;
    let totalBytes = 0;
    let indexBytes = -1;
    const perTop = new Map<string, number>();
    const overlong: string[] = [];
    const stack: string[] = [''];
    while (stack.length > 0) {
      const rel = stack.pop() as string;
      const shown = rel === '' ? 'game/' : `game/${rel}/`;
      for (const e of listDir(rel === '' ? gameDir : join(gameDir, rel), shown, problems)) {
        const relPath = rel === '' ? e.name : `${rel}/${e.name}`;
        if (Buffer.byteLength(relPath) > maxPathBytes) overlong.push(`dossier cap: game/${relPath} is a path of ${fmt(Buffer.byteLength(relPath))} bytes (max ${fmt(maxPathBytes)})`);
        entries += 1;
        const top = relPath.split('/')[0] as string;
        perTop.set(top, (perTop.get(top) ?? 0) + 1);
        const full = join(gameDir, relPath);
        if (e.isDirectory) {
          stack.push(relPath);
        } else if (e.isFile) {
          const size = lstatSync(full).size;
          totalBytes += size;
          if (relPath === 'index.html') indexBytes = size;
        } else {
          problems.push(`dossier: game/${relPath} is a symbolic link or special file (game/ holds plain files and directories only)`);
        }
      }
    }
    problems.push(...overlong.slice(0, 5));
    if (overlong.length > 5) problems.push(`dossier cap: ... and ${fmt(overlong.length - 5)} more paths under game/ over ${fmt(maxPathBytes)} bytes`);
    if (entries > maxGameEntries) {
      const biggest = [...perTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, c]) => `game/${t}/ (${fmt(c)})`);
      problems.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(maxGameEntries)})${biggest.length > 0 ? `; the most in ${biggest.join(', ')}` : ''}`);
    }
    if (totalBytes > maxGameBytes) problems.push(`dossier cap: game/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(maxGameBytes)})`);
    if (indexBytes === -1) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (indexBytes > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(limits.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(limits.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds the game screenshots, the first by name the cover)');
  } else {
    const shots = listDir(shotsDir, 'screenshots/', problems)
      .filter((e) => e.isFile && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const full = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(full).size;
      if (bytes > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(full, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
    }
  }
  return problems;
}

// Stage the output: refresh game/ and screenshots/ inside the output
// directory (the directory itself is never removed — the grader mounts it),
// then let the vendored library write the dossier from what is staged.
mkdirSync(outDir, { recursive: true });
for (const sub of ['game', 'screenshots']) {
  const target = join(outDir, sub);
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
}
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
} else {
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  const gameCount = countFiles(join(outDir, 'game'));
  const shotCount = readdirSync(join(outDir, 'screenshots')).filter((n) => !n.startsWith('.')).length;
  console.log(`Starfall Survey: dossier written to ${join(outDir, 'dossier.json')} (${gameCount} game files, ${shotCount} screenshots)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const found = collectRefusals(outDir, caps);
  if (found.length === 0) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
  } else {
    console.error(
      [
        `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
        ...found.map((line) => `  ${line}`),
        `(buildDossier stopped at the first it met: ${err.message})`,
      ].join('\n'),
    );
  }
  process.exitCode = 1;
}
