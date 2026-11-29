/**
 * The local host GunnyBot offers for download.
 *
 * The site serves public/downloads/semperscribe_host.py so the download
 * comes from the same place as the page. It must be the same file as
 * host-python/semperscribe_host.py, the one with the tests: a stale copy
 * would hand users a helper nobody tested. The port the settings panel
 * names must also be the one the script binds by default, or the user is
 * told to look for a tab that never opens.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  HOST_SCRIPT_NAME,
  HOST_DEFAULT_PORT,
  HOST_DEFAULT_ORIGIN,
  HOST_LAUNCH_COMMAND,
  HOST_LAUNCHER_NAME,
  HOST_SCRIPT_PUBLIC_URL,
  hostDownloadHref,
  hostScriptHref,
} from '@/lib/gunnybot/local-host';

const root = process.cwd();
const source = readFileSync(path.join(root, 'host-python', HOST_SCRIPT_NAME));
const served = readFileSync(path.join(root, 'public', 'downloads', HOST_SCRIPT_NAME));

describe('GunnyBot local host download', () => {
  it('serves the tested script byte for byte', () => {
    expect(served.equals(source)).toBe(true);
  });

  it('names the port the script binds by default', () => {
    const m = /^DEFAULT_PORT = (\d+)$/m.exec(source.toString('utf8'));
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(HOST_DEFAULT_PORT);
    expect(HOST_DEFAULT_ORIGIN).toBe(`http://127.0.0.1:${HOST_DEFAULT_PORT}`);
  });

  it('links the download under the deployment base path', () => {
    expect(hostScriptHref('')).toBe('/downloads/semperscribe_host.py');
    expect(hostScriptHref('/semperscribe')).toBe('/semperscribe/downloads/semperscribe_host.py');
  });

  it('starts the downloaded file and skips the Microsoft Store placeholder', () => {
    expect(HOST_LAUNCH_COMMAND).toContain('\\Downloads\\semperscribe_host.py');
    expect(HOST_LAUNCH_COMMAND).toContain("-notlike '*WindowsApps*'");
    expect(HOST_LAUNCH_COMMAND).toContain('InstallPath');
    // One line, so it pastes into PowerShell as a single command.
    expect(HOST_LAUNCH_COMMAND).not.toMatch(/[\r\n]/);
    // Balanced quoting and grouping, the cheapest guard against a broken paste.
    expect((HOST_LAUNCH_COMMAND.match(/'/g) ?? []).length % 2).toBe(0);
    expect((HOST_LAUNCH_COMMAND.match(/"/g) ?? []).length % 2).toBe(0);
    const depth = (s: string, o: string, c: string) => s.split(o).length - s.split(c).length;
    expect(depth(HOST_LAUNCH_COMMAND, '(', ')')).toBe(0);
    expect(depth(HOST_LAUNCH_COMMAND, '{', '}')).toBe(0);
  });

  it('opens the cloud.gov copy of the script by its full address', () => {
    expect(HOST_SCRIPT_PUBLIC_URL).toBe('https://semperscribe.app.cloud.gov/downloads/semperscribe_host.py');
  });

  it('serves a CRLF batch starter that runs the script', () => {
    const bat = readFileSync(path.join(root, 'public', 'downloads', HOST_LAUNCHER_NAME)).toString('latin1');
    expect(hostDownloadHref(HOST_LAUNCHER_NAME, '/semperscribe')).toBe(
      '/semperscribe/downloads/start_semperscribe_host.bat',
    );
    // cmd.exe misreads labels and goto in an LF-only batch file.
    expect(bat.replace(/\r\n/g, '')).not.toMatch(/\n/);
    // Plain ASCII, so no code page turns a character into a command.
    expect(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(bat)).toBe(true);
    expect(bat).toContain(`%~dp0${HOST_SCRIPT_NAME}`);
    expect(bat).toContain(`%USERPROFILE%\\Downloads\\${HOST_SCRIPT_NAME}`);
    expect(bat).toMatch(/findstr \/v \/i "WindowsApps"/);
    // PATH only: where.exe searches the current folder first, and a
    // double-clicked file runs from Downloads.
    expect(bat).toContain('where $PATH:python.exe $PATH:py.exe');
    expect(bat).not.toMatch(/where python\.exe/);
    expect(bat).toContain('ExecutablePath');
    expect(bat).toMatch(/^pause\r?$/m);
  });
});
