// Ice Mail's hand-in program (Node 22, standard library only). The game is game/: plain static
// files, three.js vendored as a single *.min.js, no build step and no network request. This
// program copies game/ and screenshots/ into the output directory and writes dossier.json, the
// summary the judge reads, with the kit's unchanged vendor/makefun-game.ts.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts      (the grader uses /output)
//
// It writes the same bytes on every run: the dossier depends only on the files it copies.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's caps: 4 screenshots of at most 256 KiB, 993 entries and 48 MiB in game/. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy one directory of the repository into the output, refusing links (the gate wants plain files). */
function copyTree(name: string): void {
  const from = join(repoRoot, name);
  if (!existsSync(from)) throw new Error(`${name}/ is missing from the repository`);
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (lstatSync(path).isSymbolicLink()) throw new Error(`${path} is a symbolic link; ${name}/ must hold plain files`);
      if (entry.isDirectory()) walk(path);
    }
  };
  walk(from);
  cpSync(from, join(outputDir, name), { recursive: true });
}

/** The screenshots, sorted as buildDossier reads them; the first is the cover. */
function listScreenshots(): string[] {
  return readdirSync(join(outputDir, 'screenshots'))
    .filter((n) => !n.startsWith('.'))
    .sort();
}

function main(): number {
  mkdirSync(outputDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  const shots = listScreenshots();
  if (shots.length < 3 || shots.length > 4) {
    console.error(`main.ts: screenshots/ holds ${shots.length} images; the gate takes 3 or 4`);
    return 1;
  }
  let dossier: string;
  try {
    dossier = buildDossier(outputDir, CAPS);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    return 1;
  }
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const cover = shots[0];
  console.log(`main.ts: wrote game/, ${shots.length} screenshots (cover ${cover}) and dossier.json (${Buffer.byteLength(dossier)} bytes)`);
  return 0;
}

process.exitCode = main();
