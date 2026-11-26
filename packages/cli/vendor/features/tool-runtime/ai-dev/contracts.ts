export const AI_DEV_TOOL_SLUGS = [
  "prompt-log-sanitizer",
  "token-counter",
  "json-to-types",
] as const;

export type AiDevToolSlug = (typeof AI_DEV_TOOL_SLUGS)[number];

export const AI_DEV_LIMITS = {
  maxInputBytes: 512 * 1024,
} as const;
