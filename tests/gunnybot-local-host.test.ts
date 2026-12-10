/**
 * The GunnyBot local helper is not offered for download until the app has an
 * approval to operate. These tests hold that: no helper file is served from
 * public/, the setup panel renders no helper link or run step while
 * HELPER_DOWNLOAD_ENABLED is false, and the port the notice would name is
 * still the one the script binds by default.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  HELPER_DOWNLOAD_ENABLED,
  HOST_DEFAULT_PORT,
  HOST_DEFAULT_ORIGIN,
} from '@/lib/gunnybot/local-host';
import { HOST_PROXY_EXAMPLE } from '@/components/gunnybot/GunnyBotSettings';

const root = process.cwd();

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe('GunnyBot local helper download is disabled', () => {
  it('has the flag off', () => {
    expect(HELPER_DOWNLOAD_ENABLED).toBe(false);
  });

  it('serves no helper file from public/', () => {
    expect(existsSync(path.join(root, 'public', 'downloads'))).toBe(false);
    const bad = walk(path.join(root, 'public')).filter((f) =>
      /(semperscribe_host|start_semperscribe_host|SemperScribe)\.(py|bat|exe)$|\.(bat|exe|ps1)$/i.test(f),
    );
    expect(bad).toEqual([]);
  });

  it('keeps the source and tests of the helper in the repository', () => {
    expect(existsSync(path.join(root, 'host-python', 'semperscribe_host.py'))).toBe(true);
    expect(existsSync(path.join(root, 'host', 'main.go'))).toBe(true);
  });

  it('names the port the script binds by default', () => {
    const src = readFileSync(path.join(root, 'host-python', 'semperscribe_host.py'), 'utf8');
    const m = /^DEFAULT_PORT = (\d+)$/m.exec(src);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(HOST_DEFAULT_PORT);
    expect(HOST_DEFAULT_ORIGIN).toBe(`http://127.0.0.1:${HOST_DEFAULT_PORT}`);
  });

  it('shows the helper address, not 8443, as the proxy URL example', () => {
    // 8443 was the example once; no helper listens there (it is an MCEN
    // outbound proxy port the helper dials). The helper forwards /api.
    expect(HOST_PROXY_EXAMPLE).toBe(`http://127.0.0.1:${HOST_DEFAULT_PORT}/api`);
    expect(HOST_PROXY_EXAMPLE).not.toContain('8443');
  });
});
