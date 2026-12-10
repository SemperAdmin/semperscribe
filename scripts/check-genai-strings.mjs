#!/usr/bin/env node
/**
 * POA&M 05 guard: a production build must carry no GenAI client code.
 *
 * Walks a build output directory recursively and reads EVERY file, text
 * or binary (binary as latin1, so a byte sequence matches whatever the
 * file is), for strings only GunnyBot's client code or its local helper
 * would put there: the GenAI.mil gateway, the loopback address, and the
 * helper's ports. Any hit prints file + string and exits 1.
 *
 * GENAI_ENABLED unset (the default, and every deployed build) aliases
 * GunnyBot to a stub (next.config.ts), so a clean build passes. A hit
 * means GenAI code, an address or a helper download reached the output.
 *
 * Allow-list: none. A third-party file that trips a pattern is reported,
 * not skipped; an exception would have to be added here per file and
 * string, explicitly.
 *
 * Runs in CI (.github/workflows/test.yml) and in both deploy workflows
 * right after their build step.
 *
 * Usage: node scripts/check-genai-strings.mjs [outDir]   (default: out)
 * Exit 0 when clean, 1 on any hit or a missing directory.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

export const GENAI_STRINGS = Object.freeze([
  'api.genai.mil',
  '127.0.0.1',
  'localhost:87',
  ':8443',
  ':8765',
  ':8766',
  ':8767',
  ':8768',
]);

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(full);
    } else if (entry.isFile()) {
      yield full;
    } else if (entry.isSymbolicLink()) {
      // Follow a link to a file; never recurse through a linked directory.
      try {
        if (statSync(full).isFile()) yield full;
      } catch {
        // dangling link: nothing to read
      }
    }
  }
}

/**
 * Scans outDir. Returns { ok, hits, problems } where each hit is
 * { file, string } with file relative to outDir.
 */
export function checkGenaiStrings(outDir) {
  if (!existsSync(outDir) || !statSync(outDir).isDirectory()) {
    return { ok: false, hits: [], problems: [`${outDir} is not a directory`] };
  }
  const hits = [];
  for (const file of walk(outDir)) {
    const text = readFileSync(file).toString('latin1');
    for (const s of GENAI_STRINGS) {
      if (text.includes(s)) hits.push({ file: relative(outDir, file), string: s });
    }
  }
  const problems = hits.map(h => `${h.file}: ${h.string}`);
  return { ok: hits.length === 0, hits, problems };
}

function main() {
  const outDir = process.argv[2] ?? 'out';
  const { ok, problems } = checkGenaiStrings(outDir);
  if (ok) {
    console.log(`[check-genai-strings] ok  no GenAI strings in ${outDir}`);
    process.exit(0);
  }
  console.log(`[check-genai-strings] FAIL GenAI strings in ${outDir}:`);
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
