# SemperScribe local host, Python edition

> **Distribution disabled (POA&M 05, 2026-12-10).** The helper is not offered for download until the application has an approval to operate. The deployed site carries no GunnyBot (it is built in only with `GENAI_ENABLED=true`), so the helper has nothing to serve it to. This source is kept for development and a future assessment. Its default port is 8765 (`DEFAULT_PORT`), and the proxy URL it serves is `http://127.0.0.1:8765/api`.

One file, `semperscribe_host.py`. It uses only Python's standard library, so it needs nothing installed beyond Python 3.9 or later.

It does the same job as the Go build in `host/`: it serves SemperScribe on `http://127.0.0.1:<port>` and forwards GunnyBot's calls to `https://api.genai.mil`. The page and the API share one address. That means the browser does no cross-site (CORS) check, and GunnyBot finds the proxy by itself.

## Run it on a Marine Corps network (MCEN) workstation

1. Download the one file from GitHub. In a browser, open:
   `https://raw.githubusercontent.com/SemperAdmin/semperscribe/main/host-python/semperscribe_host.py`
   and save the page as `semperscribe_host.py`.
2. In PowerShell, in the folder where you saved it, run:
   ```powershell
   py -I semperscribe_host.py
   ```
   If `py` is not found, use `python -I` instead. The `-I` (isolated mode) stops Python loading a look-alike `json.py` or `__future__.py` from the folder the script sits in.
3. A browser tab opens on `http://127.0.0.1:<port>`. In that tab, open Settings, then the Assistant tab. The proxy line should read **Proxy detected automatically**.
4. Paste your STARK key, choose Save, then Test connection.
5. Leave the PowerShell window open. Closing it, or pressing Ctrl+C, stops GunnyBot.

The page itself is fetched from `semperscribe.app.cloud.gov` through the same proxy, and kept in memory while the host runs. To serve a local static build instead, put an `out` folder next to the script or pass `--webroot <folder>`.

## Outbound routes

| `--proxy` (or `SEMPERSCRIBE_PROXY`) | Routes tried, in order |
|---|---|
| `auto` (default) | `quanproxy:8080`, `quanproxy:8443`, `pndlproxy:8080`, `fstrproxy:8080`, direct |
| `quan`, `pndl`, `fstr` | that site on `:8080`, then `:8443`, then direct |
| `http://host:port` | that proxy, then direct |
| `none` | direct only |

These were measured on an MCEN workstation on 2026-11-29, with `curl.exe` against `api.genai.mil` and one run each:
- `quanproxy:8080`: 0.66 s, and no sign-in needed.
- Direct: 5.5 s.
- `quanproxy:8443`: 9.4 s.

How routing behaves:
- A route that can't be opened is skipped for five minutes.
- A chat request that reached GenAI.mil is never sent a second time.
- The console prints the route that worked.

This edition does not sign in to a proxy. A proxy that asks for a sign-in (HTTP 407) is reported and skipped. If every route asks for one, use the Go build in `host/`, which signs in with your Windows account.

## Security

- **Network:** listens on `127.0.0.1` only.
- **What it forwards:** three API paths, with one method each.
- **Who can use it:** it refuses requests from other origins and requests marked cross-site. It never sends CORS headers, so no other website can use it through your browser.
- **Your key:** stays in memory only. It is never stored, logged or printed.
- **Logging:** request and response bodies are never logged.
- **Certificates:** checked against the Windows certificate store. Verification is never turned off.
- **Page security policy:** the page gets the same Content-Security-Policy that cloud.gov sends.

## Tests

```bash
python -I -m unittest discover -s host-python -p "test_*.py"
```

The tests that use encrypted connections need the `openssl` command, to make a throwaway certificate. Where `openssl` is missing, those tests are skipped. CI runs the suite on Linux and Windows (`.github/workflows/python-host.yml`).
