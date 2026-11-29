/**
 * The SemperScribe local host, as GunnyBot offers it for download.
 *
 * GenAI.mil refuses calls made straight from a browser, so GunnyBot needs a
 * helper on the user's own computer (host-python/semperscribe_host.py). The
 * site serves a copy of that file next to the page, so the download comes
 * from the same place as the page, matches the deployed version, and works
 * on a network that blocks GitHub. tests/gunnybot-local-host.test.ts holds
 * the served copy byte for byte to the source and the port below to the
 * script's default.
 */

export const HOST_SCRIPT_NAME = 'semperscribe_host.py';

/**
 * The address the helper serves on by default. Fixed, not random: the
 * browser keeps saved documents per address, so a new port on every run
 * would show an empty library each time.
 */
export const HOST_DEFAULT_PORT = 8765;

export const HOST_DEFAULT_ORIGIN = `http://127.0.0.1:${HOST_DEFAULT_PORT}`;

/** Where the site serves the script, under the deployment's base path. */
export function hostScriptHref(basePath: string = process.env.NEXT_PUBLIC_BASE_PATH ?? ''): string {
  return `${basePath}/downloads/${HOST_SCRIPT_NAME}`;
}

/**
 * One PowerShell line that finds Python and starts the helper from the
 * Downloads folder.
 *
 * Python is looked for the way it was found by hand on an MCEN workstation
 * on 2026-11-29: `python` on PATH was only the Microsoft Store placeholder
 * (under WindowsApps), and Anaconda was found through the registry key
 * Python installs write (PEP 514), whose default value is the install
 * folder. So: python.exe or py.exe on PATH, skipping WindowsApps, then the
 * registry's ExecutablePath or install folder. No execution policy applies
 * to a command typed at the prompt.
 */
export const HOST_LAUNCH_COMMAND =
  "$py = @(Get-Command python.exe, py.exe -All -ErrorAction SilentlyContinue | " +
  "Where-Object Source -notlike '*WindowsApps*' | ForEach-Object Source) + " +
  "@(Get-ChildItem HKCU:\\Software\\Python, HKLM:\\Software\\Python -Recurse -ErrorAction SilentlyContinue | " +
  "Where-Object PSChildName -eq InstallPath | " +
  "ForEach-Object { $_.GetValue('ExecutablePath'); $d = $_.GetValue(''); if ($d) { Join-Path $d 'python.exe' } }) | " +
  "Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1; " +
  "if ($py) { & $py \"$HOME\\Downloads\\" + HOST_SCRIPT_NAME + "\" } " +
  "else { 'Python was not found. Install Python 3.9 or later, or Anaconda, from Software Center.' }";
