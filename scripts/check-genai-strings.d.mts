export declare const GENAI_STRINGS: readonly string[];
export function checkGenaiStrings(outDir: string): {
  ok: boolean;
  hits: { file: string; string: string }[];
  problems: string[];
};
