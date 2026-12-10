'use client';

import React, { useEffect, useState } from 'react';
import { useHydrated } from '@/hooks/useHydrated';
import { useSyncedState } from '@/hooks/useSyncedState';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { KeyRound, Check, Loader2, ShieldAlert, Server, XCircle, Globe, Download, Copy, ExternalLink } from 'lucide-react';
import { useGunnyStore } from '@/store/gunnyStore';
import { getAdapter } from '@/lib/gunnybot/providers';
import { streamChat } from '@/lib/gunnybot/client';
import { setKey as saveKey, clearKey, getKey } from '@/lib/gunnybot/keyring';
import {
  getProxyUrl,
  setProxyUrl,
  clearProxyUrl,
  classifyProxyUrl,
  isRemoteProxyUrl,
  defaultLoopbackProxyUrl,
} from '@/lib/gunnybot/proxy-config';
import type { GunnyProviderId } from '@/lib/gunnybot/types';
import { dataNotice } from '@/lib/gunnybot/data-notice';
import {
  HELPER_DOWNLOAD_ENABLED,
  HOST_SCRIPT_NAME,
  HOST_DEFAULT_ORIGIN,
  HOST_LAUNCH_COMMAND,
  HOST_LAUNCHER_NAME,
  HOST_SCRIPT_PUBLIC_URL,
  hostDownloadHref,
  hostScriptHref,
} from '@/lib/gunnybot/local-host';
import { useToast } from '@/hooks/use-toast';
import { isEdmsMode } from '@/lib/edms-mode';

/**
 * The proxy URL the local helper serves by default: its fixed port
 * (HOST_DEFAULT_PORT, 8765, the same as DEFAULT_PORT in
 * host-python/semperscribe_host.py) plus the /api prefix it forwards.
 * Earlier builds showed port 8443 here, which no helper listens on (8443
 * is an MCEN outbound proxy port the helper dials, not its own).
 */
export const HOST_PROXY_EXAMPLE = `${HOST_DEFAULT_ORIGIN}/api`;

function hostOf(url: string): string {
  const c = classifyProxyUrl(url);
  return c.kind === 'invalid' ? url : c.host;
}

export function GunnyBotSettings() {
  const provider = useGunnyStore(s => s.provider);
  const setProvider = useGunnyStore(s => s.setProvider);
  const model = useGunnyStore(s => s.model);
  const setModel = useGunnyStore(s => s.setModel);
  const keyPresent = useGunnyStore(s => s.keyPresent);
  const setKeyPresent = useGunnyStore(s => s.setKeyPresent);
  const { toast } = useToast();

  const [keyInput, setKeyInput] = useState('');
  const [testing, setTesting] = useState(false);

  // Browser-only reads. localStorage (proxy URL) and sessionStorage (EDMS
  // flag) do not exist during the static-export prerender, so both derive
  // from the hydration state: false on the server and the hydration
  // render, then read once on the first client render.
  const hydrated = useHydrated();
  const [proxyInput, setProxyInput] = useState('');
  // P2-2: a proxy off this machine is refused by normalizeProxyUrl in
  // every mode (owner ruling 2026-10-21: no key goes to a remote URL).
  // This panel names the host in its refusal so the user reads why.
  const [edmsLocked] = useSyncedState(hydrated, h => h && isEdmsMode());
  // Proxy base URL for the selected provider. Kept in step from
  // handleProviderChange and the save/clear handlers afterwards.
  const [proxySaved, setProxySaved] = useSyncedState(hydrated, (h): string | null =>
    h ? getProxyUrl(provider) : null,
  );

  const adapter = getAdapter(provider);
  const models = adapter?.models ?? [];

  // True when the provider is known to refuse direct browser calls. The
  // flag is measured per provider in lib/gunnybot/providers.ts.
  const proxyRequired = adapter !== null && !adapter.browserDirect;
  // Proxy implied by the page origin when the SemperScribe local host
  // serves this page. Derived in render from the hydration flag, so the
  // prerender and the hydration render both see null. Never stored, and
  // never shown as a saved value: the send path (client.ts) reaches the
  // same function at the end of its own resolution chain.
  const autoProxy = hydrated ? defaultLoopbackProxyUrl(provider) : null;
  const proxyMissing = proxyRequired && proxySaved === null && autoProxy === null;
  const pendingProxy = classifyProxyUrl(proxyInput);
  const pendingRemoteHost = pendingProxy.kind === 'remote' ? pendingProxy.host : null;
  const savedProxyRemote = proxySaved !== null && isRemoteProxyUrl(proxySaved);
  const savedProxyHost = proxySaved !== null ? hostOf(proxySaved) : '';

  const handleProviderChange = (value: string) => {
    if (edmsLocked) return;
    const next = value as GunnyProviderId;
    setProvider(next);
    const first = getAdapter(next)?.models[0]?.id;
    if (first) {
      setModel(first);
    }
    setKeyPresent(getKey(next) !== null);
    setProxySaved(getProxyUrl(next));
    setProxyInput('');
  };

  const handleSaveKey = () => {
    const trimmed = keyInput.trim();
    if (trimmed.length === 0) {
      return;
    }
    if (adapter && !adapter.validateKeyShape(trimmed)) {
      toast({
        title: 'Key shape looks off',
        description: 'Saving anyway. Confirm it matches your provider.',
      });
    }
    saveKey(provider, trimmed);
    setKeyPresent(true);
    setKeyInput('');
    toast({ title: 'Key saved for this session', description: 'Kept in memory only — re-enter it after a reload.' });
  };

  const handleClearKey = () => {
    clearKey(provider);
    setKeyPresent(false);
    toast({ title: 'Key cleared' });
  };

  const handleSaveProxy = () => {
    if (pendingRemoteHost !== null) {
      toast({
        title: 'Remote proxy not permitted',
        description:
          'The proxy at ' + pendingRemoteHost + ' is not on this machine. GunnyBot only sends ' +
          'through a proxy on this machine (127.0.0.1), because the proxy receives your API key ' +
          'and your draft. Nothing was saved.',
        variant: 'destructive',
      });
      return;
    }
    const normalized = setProxyUrl(provider, proxyInput);
    if (normalized === null) {
      toast({
        title: 'Proxy URL rejected',
        description:
          'Give a full http or https base URL with no query string, for example ' + HOST_PROXY_EXAMPLE,
        variant: 'destructive',
      });
      return;
    }
    setProxySaved(normalized);
    setProxyInput('');
    toast({ title: 'Proxy saved', description: normalized });
  };

  const handleClearProxy = () => {
    clearProxyUrl(provider);
    setProxySaved(null);
    toast({ title: 'Proxy cleared' });
  };

  const handleTest = async () => {
    const key = getKey(provider);
    if (!key) {
      toast({ title: 'No key set', description: 'Save an API key first.', variant: 'destructive' });
      return;
    }
    setTesting(true);
    // Success requires real text back. A bare done event proves only that
    // the transport closed, which is how an empty answer used to report
    // "Connection good". The budget is generous so a reasoning model does
    // not spend the whole allowance on thinking and return nothing.
    let sawText = false;
    let errMsg = '';
    await streamChat(
      {
        provider,
        model,
        apiKey: key,
        messages: [{ role: 'user', content: 'Reply with the single word: ready' }],
        maxOutputTokens: 256,
        // Reasoning off for the probe only. Feature calls keep it on.
        disableReasoning: true,
      },
      {
        onEvent: e => {
          if (e.kind === 'token' && e.text.trim().length > 0) {
            sawText = true;
          }
          if (e.kind === 'error') {
            errMsg = e.message;
          }
        },
      },
    );
    setTesting(false);
    if (sawText && errMsg.length === 0) {
      toast({ title: 'Connection good', description: adapter?.label + ' answered.' });
      return;
    }
    const description =
      errMsg.length > 0
        ? errMsg
        : 'The provider accepted the request and returned no text. Check the model ID against what your key supports.';
    toast({ title: 'Connection failed', description, variant: 'destructive' });
  };

  return (
    <div className="mt-4 space-y-6">
      <p className="text-sm text-muted-foreground">
        GunnyBot uses your own provider API key. The key is held in memory only — it never touches browser storage and is forgotten when you reload or close the tab.
      </p>

      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">Provider</h3>
        {edmsLocked && (
          <div className="rounded-md border border-blue-500/30 bg-blue-500/5 p-3 flex gap-2">
            <ShieldAlert className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground">
              EDMS mode. This draft is bound for an EDMS request. GunnyBot sends only to GenAI.mil,
              through the local helper on this machine.
            </p>
          </div>
        )}
        <Select value={provider} onValueChange={handleProviderChange} disabled={edmsLocked}>
          <SelectTrigger className="bg-background border-input" aria-label="Provider">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="genaimil">GenAI.mil (DoD)</SelectItem>
          </SelectContent>
        </Select>

        <div className="space-y-2">
          <Label className="text-xs font-medium text-muted-foreground" htmlFor="gunnybot-model">Model</Label>
          <Select value={models.some(m => m.id === model) ? model : ''} onValueChange={setModel}>
            <SelectTrigger className="bg-background border-input" id="gunnybot-model">
              <SelectValue placeholder="Pick a model" />
            </SelectTrigger>
            <SelectContent>
              {models.map(m => (
                <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            aria-label="Model ID"
            value={model}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setModel(e.target.value)}
            placeholder="or type a model ID"
            className="bg-background border-input font-mono text-xs"
          />
          <p className="text-[10px] text-muted-foreground">Model IDs change over time. Type any current ID your key supports.</p>
        </div>
      </div>

      {proxyRequired && (
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">Provider proxy</h3>

          {proxyMissing && (
            <div className="rounded-md border border-red-500/40 bg-red-500/5 p-3 flex gap-2">
              <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <div className="text-xs text-muted-foreground space-y-1">
                <p className="font-semibold text-foreground">
                  {adapter?.label} will not work until you set a proxy URL.
                </p>
                <p>
                  This gateway refuses browser calls. Measured on a government workstation: the
                  network path is healthy, and the server sends no CORS headers, so the browser
                  discards the answer before your key is ever presented. No setting in this app
                  changes that.
                </p>
                {edmsLocked && (
                  <p className="text-red-600 dark:text-red-400">
                    GunnyBot stays unavailable for this draft until the local helper is running.
                  </p>
                )}
              </div>
            </div>
          )}

          {proxyMissing && <LocalHostSetup onCopied={() => toast({ title: 'Command copied' })} />}

          {proxySaved === null && autoProxy !== null && (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono text-[10px]">
                  <Server className="w-3 h-3 mr-1" /> {autoProxy}
                </Badge>
              </div>
              <p className="text-[10px] text-muted-foreground">
                Proxy detected automatically. This page is served by the SemperScribe local host, so
                requests go to it on this machine. Nothing to set. A URL saved below takes precedence.
              </p>
            </div>
          )}

          {proxySaved !== null && (
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className={savedProxyRemote
                    ? 'text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700 font-mono text-[10px]'
                    : 'text-green-700 dark:text-green-400 border-green-300 dark:border-green-700 font-mono text-[10px]'}
                >
                  {savedProxyRemote ? <Globe className="w-3 h-3 mr-1" /> : <Server className="w-3 h-3 mr-1" />} {proxySaved}
                </Badge>
                <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={handleClearProxy}>Clear proxy</Button>
              </div>
              <p className="text-[10px] text-muted-foreground">
                {savedProxyRemote
                  ? 'Destination: ' + savedProxyHost + ' (remote). The send path refuses this proxy: ' +
                    'GunnyBot never sends your API key or your draft off this machine. Clear it and ' +
                    'set a 127.0.0.1 address.'
                  : 'Destination: this machine (loopback).'}
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <Input
              aria-label="Proxy URL"
              value={proxyInput}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setProxyInput(e.target.value)}
              placeholder={proxySaved !== null ? 'Replace the proxy URL...' : HOST_PROXY_EXAMPLE}
              autoComplete="off"
              spellCheck={false}
              className="bg-background border-input font-mono text-xs"
            />
            <Button variant="outline" size="sm" onClick={handleSaveProxy} disabled={proxyInput.trim().length === 0}>
              <Server className="w-3 h-3 mr-1" /> Save proxy
            </Button>
          </div>
          {pendingRemoteHost !== null && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {pendingRemoteHost} is not on this machine. GunnyBot only permits a loopback proxy, in
              every mode, because the proxy receives your API key and your draft.
            </p>
          )}
          <p className="text-[10px] text-muted-foreground">
            Requests go to this address instead of the provider. The proxy runs on your machine, holds
            no key, and forwards the one you set below. It is not a secret, so unlike your key it is
            remembered across reloads.
          </p>
        </div>
      )}

      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">API Key</h3>
        {keyPresent && (
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-green-700 dark:text-green-400 border-green-300 dark:border-green-700">
              <Check className="w-3 h-3 mr-1" /> Key set for this session
            </Badge>
            <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={handleClearKey}>Clear</Button>
          </div>
        )}
        <div className="flex gap-2">
          <Input
            type="password"
            aria-label="API key"
            value={keyInput}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setKeyInput(e.target.value)}
            placeholder={keyPresent ? 'Replace the saved key...' : 'Paste your API key'}
            autoComplete="off"
            className="bg-background border-input font-mono text-xs"
          />
          <Button variant="outline" size="sm" onClick={handleSaveKey} disabled={keyInput.trim().length === 0}>
            <KeyRound className="w-3 h-3 mr-1" /> Save
          </Button>
        </div>
        <Button variant="outline" size="sm" onClick={handleTest} disabled={!keyPresent || testing || proxyMissing}>
          {testing ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Check className="w-3 h-3 mr-1" />}
          Test connection
        </Button>
        {proxyMissing && keyPresent && (
          <p className="text-[10px] text-muted-foreground">
            Test connection is unavailable until the proxy URL is set. Sending now would fail with an
            unreadable browser error rather than tell you anything.
          </p>
        )}
      </div>

      <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 flex gap-2">
        <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground">
          What you send to GunnyBot leaves your browser and goes to your chosen provider under your key. {dataNotice(provider)}
        </p>
      </div>
    </div>
  );
}

/**
 * Setup steps for the SemperScribe local host, shown while GenAI.mil has no
 * proxy. The page served by the host detects the proxy on its own
 * (defaultLoopbackProxyUrl), so after these steps the user only types the key.
 */
function LocalHostSetup({ onCopied }: { onCopied: () => void }) {
  if (!HELPER_DOWNLOAD_ENABLED) return <LocalHostNotice />;
  return <LocalHostSetupSteps onCopied={onCopied} />;
}

/** Shown while the helper download is off: what it is, no download, no run steps. */
function LocalHostNotice() {
  return (
    <div className="rounded-md border border-border bg-muted/30 p-3 space-y-2 text-xs" data-testid="local-host-setup">
      <p className="font-semibold text-foreground">GunnyBot for GenAI.mil</p>
      <p className="text-muted-foreground">
        GunnyBot uses GenAI.mil through a small helper that runs on your own computer. The helper is
        not available for download until this app is approved for official use.
      </p>
      <p className="text-muted-foreground">
        Once available, the helper listens only on your own computer (127.0.0.1), talks only to
        GenAI.mil, and keeps your key in memory.
      </p>
    </div>
  );
}

function LocalHostSetupSteps({ onCopied }: { onCopied: () => void }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(HOST_LAUNCH_COMMAND);
      onCopied();
    } catch {
      // Clipboard refused (policy or an old browser). The command is in a
      // selectable box, so the user copies it by hand.
    }
  };
  return (
    <div className="rounded-md border border-border bg-muted/30 p-3 space-y-3 text-xs" data-testid="local-host-setup">
      <p className="font-semibold text-foreground">Set up GunnyBot for GenAI.mil on this computer</p>
      <p className="text-muted-foreground">
        GenAI.mil only answers through a small helper running on your own computer. You set it up
        once. It needs Python 3.9 or later; Anaconda counts. Check that your command allows running
        it before you start.
      </p>
      <ol className="list-decimal pl-4 space-y-3 text-muted-foreground">
        <li className="space-y-1">
          <p>Download the helper and save it in your Downloads folder.</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={hostScriptHref()} download={HOST_SCRIPT_NAME}>
                <Download className="w-3 h-3 mr-1" /> Download {HOST_SCRIPT_NAME}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={HOST_SCRIPT_PUBLIC_URL} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="w-3 h-3 mr-1" /> Open {HOST_SCRIPT_NAME} in a new tab
              </a>
            </Button>
          </div>
          <p className="text-[10px]">
            If the browser warns that the file is not commonly downloaded, choose Keep. If the
            download does not start, use Open in a new tab, press Ctrl+S, and save it as{' '}
            <span className="font-mono">{HOST_SCRIPT_NAME}</span> in Downloads.
          </p>
        </li>
        <li className="space-y-1">
          <p>
            Download the starter, save it in the same Downloads folder, and double-click it. It
            finds Python, Anaconda included, and starts the helper.
          </p>
          <Button asChild variant="outline" size="sm">
            <a href={hostDownloadHref(HOST_LAUNCHER_NAME)} download={HOST_LAUNCHER_NAME}>
              <Download className="w-3 h-3 mr-1" /> Download {HOST_LAUNCHER_NAME}
            </a>
          </Button>
          <p className="text-[10px]">
            If Windows says it protected your PC, choose More info, then Run anyway.
          </p>
          <details className="pt-1">
            <summary className="cursor-pointer">Advanced: start it from PowerShell instead</summary>
            <div className="space-y-1 pt-1">
              <p>
                Open PowerShell from the Start menu, paste this command, and press Enter.
              </p>
              <pre
                aria-label="PowerShell command"
                className="whitespace-pre-wrap break-all rounded bg-background border border-input p-2 font-mono text-[10px] text-foreground select-all"
              >
                {HOST_LAUNCH_COMMAND}
              </pre>
              <Button variant="outline" size="sm" onClick={copy}>
                <Copy className="w-3 h-3 mr-1" /> Copy command
              </Button>
              <p className="text-[10px]">
                Saved the file somewhere else? Change the path at the end of the command.
              </p>
            </div>
          </details>
        </li>
        <li>
          A new SemperScribe tab opens at <span className="font-mono">{HOST_DEFAULT_ORIGIN}</span>.
          Use GunnyBot in that tab: it finds the helper by itself. Paste your key there, Save, then
          Test connection.
        </li>
        <li>Keep the black helper window open while you use GunnyBot. Closing it stops the helper.</li>
      </ol>
      <p className="text-[10px] text-muted-foreground">
        The browser keeps saved documents separately for each address. To bring documents from this
        tab into the helper&apos;s tab, use Export, Save as Data Package here, then File, Import
        Data Package there. If GenAI.mil says the key is locked, open the unlock link it gives and sign in with
        your CAC.
      </p>
    </div>
  );
}
