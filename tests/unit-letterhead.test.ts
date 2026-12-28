import { describe, it, expect, beforeAll } from 'vitest';
import { UNITS } from '@/lib/units';
import { loadUnits } from '@/lib/reference-data';
import { resolveUnit, findUnit } from '@/hooks/useUserProfile';

const SEVENTH_COMM = [
  '7TH COMMUNICATION BATTALION',
  'III MARINE INFORMATION GROUP',
  'III MARINE EXPEDITIONARY FORCE FMF',
];

describe('unit letterhead overrides', () => {
  beforeAll(async () => { await loadUnits(); });

  it('7th Comm Bn carries the spelled-out letterhead and keeps its abbreviation for search', () => {
    const unit = UNITS.find(u => u.ruc === '21635');
    expect(unit?.unitName).toBe('7TH COMM BN MIG III MEF');
    expect(unit?.letterhead).toEqual(SEVENTH_COMM);
    expect(unit?.streetAddress).toBe('OPC 567 BOX 53');
    expect(`${unit?.cityState} ${unit?.zip}`).toBe('FPO AP 96384-9001');
  });

  it('resolveUnit (profile default unit, EDMS prefill) returns the letterhead lines', () => {
    const r = resolveUnit('21635');
    expect(r.headingLines).toEqual(SEVENTH_COMM);
    expect(r.line1).toBe('7TH COMMUNICATION BATTALION');
    expect(r.line2).toBe('OPC 567 BOX 53');
    expect(r.line3).toBe('FPO AP 96384-9001');
  });

  it('MATSG-23 (MCC G91) prints the spelled-out name and corrected address', () => {
    const unit = UNITS.find(u => u.mcc === 'G91');
    expect(unit?.unitName).toBe('MATSG-23 TRNG COM NAS PENSACOLA FL');
    expect(unit?.letterhead).toEqual(['MARINE AVIATION TRAINING SUPPORT GROUP 23']);
    const r = resolveUnit('06015', 'G91');
    expect(r.headingLines).toEqual(['MARINE AVIATION TRAINING SUPPORT GROUP 23']);
    expect(r.line2).toBe('211 FARRAR ROAD');
    expect(r.line3).toBe('PENSACOLA FLORIDA 32508-5009');
  });

  it('2d Intel Bn (RUC 20362) prints the spelled-out name and its MIG II MEF parent', () => {
    const lines = ['2D INTELLIGENCE BATTALION', 'II MARINE EXPEDITIONARY FORCE INFORMATION GROUP'];
    const unit = UNITS.find(u => u.ruc === '20362');
    expect(unit?.unitName).toBe('2D INTEL BN MIG II MEF');
    expect(unit?.letterhead).toEqual(lines);
    const r = resolveUnit('20362');
    expect(r.headingLines).toEqual(lines);
    expect(r.line2).toBe('PSC BOX 20139');
    expect(r.line3).toBe('CAMP LEJEUNE NC 28542-0139');
  });

  it('CLR 27 (RUC 27101, MCC 15B) prints the spelled-out name and its 2d MLG parent', () => {
    const lines = ['COMBAT LOGISTICS REGIMENT 27', '2D MARINE LOGISTICS GROUP, FMF'];
    const unit = UNITS.find(u => u.mcc === '15B');
    expect(unit?.ruc).toBe('27101');
    expect(unit?.unitName).toBe('CLR 27 2D MLG');
    expect(unit?.letterhead).toEqual(lines);
    const r = resolveUnit('27101', '15B');
    expect(r.headingLines).toEqual(lines);
    expect(r.line2).toBe('PSC BOX 20125');
    expect(r.line3).toBe('CAMP LEJEUNE NC 28542-0125');
  });

  it('2/2 (RUC 12120, MCC V22) prints "2D BATTALION, 2D MARINES" over 2D MARINE DIVISION FMF', () => {
    const lines = ['2D BATTALION, 2D MARINES', '2D MARINE DIVISION FMF'];
    const unit = UNITS.find(u => u.ruc === '12120');
    expect(unit?.mcc).toBe('V22');
    expect(unit?.unitName).toBe('2/2 2D MARDIV');
    expect(unit?.letterhead).toEqual(lines);
    const r = resolveUnit('12120', 'V22');
    expect(r.headingLines).toEqual(lines);
    expect(r.line1).toBe('2D BATTALION, 2D MARINES');
    expect(r.line2).toBe('PSC BOX 20095');
    expect(r.line3).toBe('CAMP LEJEUNE NC 28542-0095');
  });

  it('3D MARDIV (RUC 13001, MCC 124) prints the division letterhead at OPC 559 BOX 63', () => {
    const lines = ['3D MARINE DIVISION, FMF', 'III MARINE EXPEDITIONARY FORCE'];
    const unit = UNITS.find(u => u.ruc === '13001' && u.mcc === '124');
    expect(unit?.unitName).toBe('HQTRS BN 3D MARDIV');
    expect(unit?.letterhead).toEqual(lines);
    const r = resolveUnit('13001', '124');
    expect(r.headingLines).toEqual(lines);
    expect(r.line2).toBe('OPC 559 BOX 63');
    expect(r.line3).toBe('FPO AP 96377-9001');
  });

  it('a shared RUC resolves to the MCC the user picked, and falls back to RUC only without one', () => {
    expect(findUnit('06015', 'G91')?.unitName).toBe('MATSG-23 TRNG COM NAS PENSACOLA FL');
    expect(findUnit('06015', 'G77')?.unitName).toBe('CNATT NAS PENSACOLA FL');
    // Profiles saved before unitMcc existed: first entry for the RUC, as before.
    expect(findUnit('06015')?.mcc).toBe('G77');
    // Unknown MCC: RUC-only fallback rather than nothing.
    expect(findUnit('06015', 'ZZZ')?.ruc).toBe('06015');
  });

  it('resolveUnit leaves headingLines undefined for units without an override', () => {
    expect(resolveUnit('11110').headingLines).toBeUndefined();
    expect(resolveUnit('11110').line1).toBe('1/1 1ST MARDIV');
  });

  it('every letterhead override is non-empty and upper case', () => {
    for (const u of UNITS.filter(x => x.letterhead)) {
      expect(u.letterhead!.length).toBeGreaterThan(0);
      for (const l of u.letterhead!) expect(l).toBe(l.toUpperCase());
    }
  });
});
