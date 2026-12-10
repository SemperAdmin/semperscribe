/**
 * Handoff N-02 (22 Oct 26 retest): the landing chip read "100% on-device -
 * no server" while GunnyBot, once given a key, sends typed text to
 * api.genai.mil. The chip may not claim an absolute the app breaks.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { LandingPage, landingAssistantCopy } from '@/components/layout/LandingPage';

afterEach(cleanup);

describe('landing page egress claim', () => {
  it('states on-device as the default and names the opt-in assistant', () => {
    const { container } = render(<LandingPage onSelectType={vi.fn()} />);
    expect(screen.getByText('On-device, AI assistant opt-in')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/100% on-device|no server/i);
    // The offline card said "Nothing ever leaves your machine" with the
    // same flaw. It now names the opt-in assistant as the exception.
    expect(container.textContent).not.toMatch(/nothing ever leaves/i);
  });

  // POA&M 05: the default build (GENAI_ENABLED unset) has no assistant.
  // Vitest renders the enabled facade, so the default copy is held here.
  it('says the assistant is not yet available in the default build', () => {
    const off = landingAssistantCopy(false);
    expect(off.chip).toBe('On-device, AI assistant not yet available');
    expect(off.offline).toBe('Nothing leaves your machine. The GunnyBot assistant is not yet available.');
    expect(`${off.chip} ${off.offline}`).not.toMatch(/opt-in|turn on|100% on-device|no server/i);
    expect(landingAssistantCopy(true).chip).toBe('On-device, AI assistant opt-in');
  });
});
