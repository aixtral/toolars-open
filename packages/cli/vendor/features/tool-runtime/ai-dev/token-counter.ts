/**
 * Pure-local Token & Context Window Estimator.
 * Uses a fast, zero-dependency multilingual BPE-calibrated heuristic across
 * ASCII words, code punctuation/indentation, and CJK / non-Latin scripts.
 */

export type ContextWindowSpec = Readonly<{
  id: string;
  label: string;
  limitTokens: number;
  percentUsed: number;
  exceeds: boolean;
}>;

export type TokenEstimate = Readonly<{
  estimatedTokens: number;
  characters: number;
  bytesUtf8: number;
  words: number;
  lines: number;
  cjkCharacters: number;
  codeSymbols: number;
  windows: readonly ContextWindowSpec[];
}>;

const CONTEXT_WINDOWS = [
  { id: "128k", label: "128K (GPT-4o / o3)", limitTokens: 128_000 },
  { id: "200k", label: "200K (Claude)", limitTokens: 200_000 },
  { id: "1m", label: "1M (Gemini)", limitTokens: 1_000_000 },
] as const;

const CJK_RE =
  /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/gu;
const CODE_SYMBOL_RE = /[{}[\]()<>;:=+\-*/\\|&!~^@#$%`]/gu;

export function estimateTokens(text: string): TokenEstimate {
  if (!text) {
    return {
      estimatedTokens: 0,
      characters: 0,
      bytesUtf8: 0,
      words: 0,
      lines: 0,
      cjkCharacters: 0,
      codeSymbols: 0,
      windows: CONTEXT_WINDOWS.map((w) => ({
        ...w,
        percentUsed: 0,
        exceeds: false,
      })),
    };
  }

  const characters = text.length;
  const bytesUtf8 = new TextEncoder().encode(text).length;
  const lines = text.split(/\r?\n/u).length;
  const words = text.trim().split(/\s+/u).filter(Boolean).length;

  const cjkMatches = text.match(CJK_RE);
  const cjkCharacters = cjkMatches ? cjkMatches.length : 0;
  const symbolMatches = text.match(CODE_SYMBOL_RE);
  const codeSymbols = symbolMatches ? symbolMatches.length : 0;

  // Calibrated BPE heuristic:
  // - CJK glyphs average ~1.4 tokens in cl100k/o200k/Claude tokenizers.
  // - Non-CJK text averages ~4 chars/token, while dense code punctuation splits
  //   more aggressively (~0.55 extra tokens per symbol).
  const nonCjkChars = Math.max(0, characters - cjkCharacters);
  const nonCjkBase = Math.max(0, nonCjkChars - codeSymbols) / 4;
  const rawEstimate = cjkCharacters * 1.4 + nonCjkBase + codeSymbols * 0.55;
  const estimatedTokens = Math.max(1, Math.round(rawEstimate));

  const windows: ContextWindowSpec[] = CONTEXT_WINDOWS.map((w) => {
    const pct = Math.min(
      100,
      Math.round((estimatedTokens / w.limitTokens) * 1000) / 10,
    );
    return {
      ...w,
      percentUsed: pct,
      exceeds: estimatedTokens > w.limitTokens,
    };
  });

  return {
    estimatedTokens,
    characters,
    bytesUtf8,
    words,
    lines,
    cjkCharacters,
    codeSymbols,
    windows,
  };
}
