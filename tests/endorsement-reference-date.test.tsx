/**
 * The Endorsement template stores the basic letter's date as "5 Jan 26".
 * The reference input built `new Date('5 Jan 26T00:00:00')`, an Invalid
 * Date, and the picker's format() threw RangeError, which took the page
 * down whenever the template was loaded.
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DatePicker } from '@/components/ui/date-picker';
import { StructuredReferenceInput } from '@/components/letter/StructuredReferenceInput';
import { EndorsementTemplate } from '@/lib/templates/endorsement';
import type { FormData } from '@/types';

describe('DatePicker', () => {
  it('shows the placeholder for an Invalid Date instead of throwing', () => {
    render(<DatePicker date={new Date('not a date')} setDate={vi.fn()} placeholder="Pick a date" />);
    expect(screen.getByRole('button', { name: /Pick a date/ })).toBeTruthy();
  });

  it('still shows a valid date', () => {
    render(<DatePicker date={new Date(2026, 0, 5)} setDate={vi.fn()} />);
    expect(screen.getByRole('button', { name: /5 Jan 26/ })).toBeTruthy();
  });
});

describe('StructuredReferenceInput', () => {
  const base = EndorsementTemplate.defaultData as unknown as FormData;

  it.each([
    ['naval, as the shipped template stores it', '5 Jan 26'],
    ['ISO, as the picker writes it', '2026-01-05'],
  ])('renders a %s reference date', (_label, referenceDate) => {
    render(<StructuredReferenceInput formData={{ ...base, referenceDate }} setFormData={vi.fn()} />);
    expect(screen.getByRole('button', { name: /5 Jan 26/ })).toBeTruthy();
  });

  it('renders an unreadable reference date as an empty picker', () => {
    render(<StructuredReferenceInput formData={{ ...base, referenceDate: 'sometime' }} setFormData={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Pick a date/ })).toBeTruthy();
  });
});
