/**
 * POA&M 05: scripts/check-genai-strings.mjs fails a build output that
 * carries any GenAI client string and passes a clean one. Run both as a
 * function and as the CLI CI calls, so the exit code is under test.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkGenaiStrings, GENAI_STRINGS } from '../scripts/check-genai-strings.mjs';

const SCRIPT = resolve(__dirname, '..', 'scripts', 'check-genai-strings.mjs');

function runCli(dir: string) {
  return spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
}

function cleanTree(): string {
  const dir = mkdtempSync(join(tmpdir(), 'check-genai-'));
  writeFileSync(join(dir, 'index.html'), '<html><body>GunnyBot helper not yet available</body></html>');
  mkdirSync(join(dir, '_next', 'static', 'chunks'), { recursive: true });
  writeFileSync(join(dir, '_next', 'static', 'chunks', 'a.js'), 'console.log("hello")');
  writeFileSync(join(dir, 'logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0x10]));
  return dir;
}

describe('check-genai-strings', () => {
  let dir = '';
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = '';
  });

  it('lists exactly the POA&M 05 strings', () => {
    expect([...GENAI_STRINGS]).toEqual([
      'api.genai.mil', '127.0.0.1', 'localhost:87', ':8443', ':8765', ':8766', ':8767', ':8768',
    ]);
  });

  it('passes a clean directory (exit 0)', () => {
    dir = cleanTree();
    expect(checkGenaiStrings(dir)).toEqual({ ok: true, hits: [], problems: [] });
    const r = runCli(dir);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('ok');
  });

  it.each([...GENAI_STRINGS])('fails when a planted file carries %s (exit 1, names file and string)', (s) => {
    dir = cleanTree();
    mkdirSync(join(dir, 'deep', 'er'), { recursive: true });
    writeFileSync(join(dir, 'deep', 'er', 'chunk.js'), `const u = "http://x${s}/v1";`);
    const res = checkGenaiStrings(dir);
    expect(res.ok).toBe(false);
    expect(res.hits).toContainEqual({ file: join('deep', 'er', 'chunk.js'), string: s });
    const r = runCli(dir);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(join('deep', 'er', 'chunk.js'));
    expect(r.stdout).toContain(s);
  });

  it('reads binary files too', () => {
    dir = cleanTree();
    writeFileSync(join(dir, 'blob.bin'), Buffer.concat([Buffer.from([0, 0xff, 0x01]), Buffer.from('api.genai.mil', 'latin1'), Buffer.from([0xfe])]));
    expect(checkGenaiStrings(dir).hits).toEqual([{ file: 'blob.bin', string: 'api.genai.mil' }]);
    expect(runCli(dir).status).toBe(1);
  });

  it('fails on a missing directory', () => {
    const missing = join(tmpdir(), 'check-genai-does-not-exist-' + Date.now());
    expect(checkGenaiStrings(missing).ok).toBe(false);
    expect(runCli(missing).status).toBe(1);
  });
});
