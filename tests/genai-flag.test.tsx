/**
 * POA&M 05: the GENAI_ENABLED build flag.
 *
 * next.config.ts aliases `@/genai` to src/genai/disabled.tsx unless
 * GENAI_ENABLED=true. Vitest does not read next.config.ts, so `@/genai`
 * here is the ENABLED facade and the default build's stub is imported by
 * path. These tests hold the two to one shape, pin what the default build
 * shows, and keep every GunnyBot import behind the alias.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import React from 'react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';
import * as Enabled from '@/genai';
import * as Disabled from '@/genai/disabled';
import { availableVideos, HOW_TO_VIDEOS, libraryGroups } from '@/lib/how-to-videos';

const ROOT = resolve(__dirname, '..');

// Compile-time: every prop shape the app passes to the enabled facade is
// accepted by the stub. typecheck:tests fails if they drift.
type Accepts<D, E> = E extends D ? true : false;
const propShapes: [
  Accepts<Parameters<typeof Disabled.GunnyBotPanel>, Parameters<typeof Enabled.GunnyBotPanel>>,
  Accepts<Parameters<typeof Disabled.GunnyBotRuntime>, Parameters<typeof Enabled.GunnyBotRuntime>>,
  Accepts<Parameters<typeof Disabled.GunnyBotSettings>, Parameters<typeof Enabled.GunnyBotSettings>>,
  Accepts<Parameters<typeof Disabled.GunnyBotDraftControl>, Parameters<typeof Enabled.GunnyBotDraftControl>>,
  Accepts<Parameters<typeof Disabled.GunnyBotRewriteControl>, Parameters<typeof Enabled.GunnyBotRewriteControl>>,
  Accepts<Parameters<typeof Disabled.GunnyBotReviewSection>, Parameters<typeof Enabled.GunnyBotReviewSection>>,
  Accepts<Parameters<typeof Disabled.reviewUnavailableReason>, Parameters<typeof Enabled.reviewUnavailableReason>>,
  Accepts<ReturnType<typeof Disabled.reviewUnavailableReason>, ReturnType<typeof Enabled.reviewUnavailableReason>>,
  Accepts<ReturnType<typeof Disabled.useOpenGunnyBot>, ReturnType<typeof Enabled.useOpenGunnyBot>>,
] = [true, true, true, true, true, true, true, true, true];

describe('GENAI_ENABLED facade and stub', () => {
  it('export the same names', () => {
    expect(Object.keys(Disabled).sort()).toEqual(Object.keys(Enabled).sort());
    expect(propShapes.every(Boolean)).toBe(true);
  });

  it('flag is true only in the enabled facade', () => {
    expect(Enabled.GENAI_ENABLED).toBe(true);
    expect(Disabled.GENAI_ENABLED).toBe(false);
  });

  it('next.config.ts aliases @/genai to the stub unless GENAI_ENABLED is the literal true', () => {
    const cfg = readFileSync(join(ROOT, 'next.config.ts'), 'utf8');
    expect(cfg).toContain("process.env.GENAI_ENABLED === 'true'");
    expect(cfg).toContain("'./src/genai/disabled.tsx'");
    expect(cfg).toMatch(/resolveAlias: genaiAlias/);
    expect(cfg).toContain("'@/genai$'");
  });
});

describe('default build (stub)', () => {
  it('Settings > Assistant shows the notice only: no input, button or link', () => {
    const { container } = render(<Disabled.GunnyBotSettings />);
    expect(screen.getByRole('heading', { name: 'GunnyBot helper not yet available' })).toBeTruthy();
    expect(screen.getByText(
      'GunnyBot explains your work using GenAI.mil through a small helper that runs on your own computer. ' +
      'The helper is not available for download until this app is approved for official use.',
    )).toBeTruthy();
    expect(screen.getByText(
      'How it would work: the helper runs only on your computer, talks only to GenAI.mil, and keeps your key in memory only.',
    )).toBeTruthy();
    expect(container.querySelectorAll('input, textarea, select, button, a').length).toBe(0);
    expect(container.textContent).not.toMatch(/127\.0\.0\.1|localhost|proxy|API key|SSN|DoD ID/i);
  });

  it('every other entry point renders nothing', () => {
    const { container } = render(
      <>
        <Disabled.GunnyBotPanel documentType="basic" />
        <Disabled.GunnyBotRuntime />
        <Disabled.GunnyBotDraftControl documentType="basic" onInsert={() => {}} />
        <Disabled.GunnyBotRewriteControl content="x" onAccept={() => {}} />
        <Disabled.GunnyBotReviewSection documentType="basic" subject="s" body="b" unavailableReason={null} />
      </>,
    );
    expect(container.innerHTML).toBe('');
    expect(Disabled.reviewUnavailableReason('counseling')).toBeNull();
  });

  it('the runtime slot clears stored assistant settings on load', async () => {
    localStorage.setItem('gunnybot.proxy.v1', '{"genaimil":"http://x/api"}');
    sessionStorage.setItem('gunnybot-key-genaimil', 'k');
    localStorage.setItem('semperscribe-user-profile', '{}');
    render(<Disabled.GunnyBotRuntime />);
    await waitFor(() => expect(localStorage.getItem('gunnybot.proxy.v1')).toBeNull());
    expect(sessionStorage.getItem('gunnybot-key-genaimil')).toBeNull();
    expect(localStorage.getItem('semperscribe-user-profile')).toBe('{}');
  });

  it('the how-to library drops the GunnyBot video unless GenAI is built in', () => {
    expect(availableVideos(true)).toHaveLength(HOW_TO_VIDEOS.length);
    const off = availableVideos(false);
    expect(off.map(v => v.id)).not.toContain('gunnybot');
    expect(off).toHaveLength(HOW_TO_VIDEOS.length - 1);
    expect(libraryGroups(off).some(g => g.key === 'power-tools')).toBe(true);
  });
});

describe('every GunnyBot import goes through @/genai', () => {
  it('no app module outside the GunnyBot tree imports it directly', () => {
    const allowed = [
      'src/genai/index.tsx',
      'src/store/gunnyStore.ts',
    ];
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) { walk(full); continue; }
        if (!/\.(ts|tsx)$/.test(name)) continue;
        const rel = relative(ROOT, full).split('\\').join('/');
        if (rel.startsWith('src/lib/gunnybot/') || rel.startsWith('src/components/gunnybot/') || allowed.includes(rel)) continue;
        const src = readFileSync(full, 'utf8');
        if (/from\s+['"](@\/(lib|components)\/gunnybot|@\/store\/gunnyStore)/.test(src) || /import\(\s*['"]@\/(lib|components)\/gunnybot/.test(src)) {
          offenders.push(rel);
        }
      }
    };
    walk(join(ROOT, 'src'));
    expect(offenders).toEqual([]);
  });
});
