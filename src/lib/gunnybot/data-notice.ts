import type { GunnyProviderId } from './types';

/**
 * What may be sent to the selected provider. GenAI.mil is authorized for CUI
 * and PII (names, SSNs, DoD ID numbers) but not PHI, and nothing classified
 * goes anywhere. Every other provider keeps the stricter rule.
 */
export function dataNotice(provider: GunnyProviderId): string {
  if (provider === 'genaimil') {
    return (
      'GenAI.mil is authorized for CUI and PII, including names, SSNs and DoD ID numbers. ' +
      'It is not authorized for PHI or classified material.'
    );
  }
  if (provider === 'gemini') {
    return (
      'Google Gemini is not authorized for CUI or PII. ' +
      'Do not enter CUI, PII, PHI, or classified text.'
    );
  }
  return 'This provider is not authorized for CUI, PII, PHI, or classified text. Do not enter any of them.';
}
