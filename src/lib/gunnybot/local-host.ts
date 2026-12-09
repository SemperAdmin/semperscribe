/**
 * The SemperScribe local host, as GunnyBot would offer it for download
 * (disabled: see HELPER_DOWNLOAD_ENABLED).
 *
 * GenAI.mil refuses calls made straight from a browser, so GunnyBot needs a
 * helper on the user's own computer (host-python/semperscribe_host.py). The
 * helper is not served for download until the app is approved for official
 * use. tests/gunnybot-local-host.test.ts holds the port below to the
 * script's default and checks that no helper file is served.
 */

/**
 * Whether GunnyBot may offer the local helper for download. Off until the
 * app has an approval to operate. While false, the settings panel shows a
 * notice and renders no download link, file name or run command. Turning it
 * on also needs the helper files restored to public/downloads/ (they are not
 * served now); tests/gunnybot-local-host.test.ts fails until then, on purpose.
 */
export const HELPER_DOWNLOAD_ENABLED = false;

export const HOST_SCRIPT_NAME = 'semperscribe_host.py';

/**
 * The address the helper serves on by default. Fixed, not random: the
 * browser keeps saved documents per address, so a new port on every run
 * would show an empty library each time.
 */
export const HOST_DEFAULT_PORT = 8765;

export const HOST_DEFAULT_ORIGIN = `http://127.0.0.1:${HOST_DEFAULT_PORT}`;

/**
 * The double-click starter for users who have not used PowerShell. It finds
 * Python the same way as HOST_LAUNCH_COMMAND and starts the script from its
 * own folder or Downloads. Checked out as CRLF (.gitattributes): cmd.exe
 * misreads labels in an LF-only batch file.
 */
export const HOST_LAUNCHER_NAME = 'start_semperscribe_host.bat';

/**
 * The script on the cloud.gov deployment, as a full address. Opening this in
 * a new tab and saving the page worked on an MCEN workstation where the
 * in-page download did not, so Settings offers it as a second way.
 */
export const HOST_SCRIPT_PUBLIC_URL = `https://semperscribe.app.cloud.gov/downloads/${HOST_SCRIPT_NAME}`;

/** Where the site serves a download, under the deployment's base path. */
export function hostDownloadHref(
  name: string,
  basePath: string = process.env.NEXT_PUBLIC_BASE_PATH ?? '',
): string {
  return `${basePath}/downloads/${name}`;
}

/** Where the site serves the script, under the deployment's base path. */
export function hostScriptHref(basePath: string = process.env.NEXT_PUBLIC_BASE_PATH ?? ''): string {
  return hostDownloadHref(HOST_SCRIPT_NAME, basePath);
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
  "if ($py) { & $py -I \"$HOME\\Downloads\\" + HOST_SCRIPT_NAME + "\" } " +
  "else { 'Python was not found. Install Python 3.9 or later, or Anaconda, from Software Center.' }";
