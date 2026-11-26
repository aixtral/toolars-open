/**
 * Pure-local Prompt / Log Secret Redactor.
 * Replaces sensitive tokens, API keys, private key blocks, emails, IPv4
 * addresses, and secret query parameters with deterministic placeholders so
 * developers can safely share logs or prompts with AI assistants.
 * Runs 100% in memory; never persists inputs or secret mappings.
 */

export type SanitizeOptions = Readonly<{
  secrets: boolean;
  tokens: boolean;
  emails: boolean;
  ips: boolean;
  queryParams: boolean;
}>;

export const DEFAULT_SANITIZE_OPTIONS: SanitizeOptions = {
  secrets: true,
  tokens: true,
  emails: true,
  ips: true,
  queryParams: true,
};

export type RedactionEntry = Readonly<{
  placeholder: string;
  kind: string;
  original: string;
}>;

export type SanitizeResult = Readonly<{
  sanitized: string;
  totalRedactions: number;
  countsByKind: Readonly<Record<string, number>>;
  entries: readonly RedactionEntry[];
}>;

// Linear-time patterns without nested quantifiers (safe against ReDoS).
const PEM_PRIVATE_KEY_RE =
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g;
const JWT_RE =
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}\b/g;
const BEARER_RE = /\b(Bearer\s+)([A-Za-z0-9._~+/=-]{16,})\b/g;
const AWS_ACCESS_KEY_RE = /\b(?:AKIA|ASIA|AGPA|AIDA|AROA)[0-9A-Z]{16}\b/g;
const PROVIDER_KEY_RE =
  /\b(?:sk-(?:proj-|live-|test-|ant-)?[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[0-9A-Za-z-]{10,}|pk_(?:live|test)_[A-Za-z0-9]{16,})\b/g;
const ENV_SECRET_ASSIGN_RE =
  /\b([A-Z0-9_]*(?:SECRET|TOKEN|API_KEY|APIKEY|PASSWORD|PASSWD|PRIVATE_KEY|ACCESS_KEY)[A-Z0-9_]*\s*[:=]\s*["']?)([^\s"',;}{&#]{8,})(["']?)/gi;
const EMAIL_RE =
  /\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}\b/g;
const IPV4_RE =
  /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;
const SECRET_QUERY_PARAM_RE =
  /([?&](?:api_?key|access_?token|auth_?token|token|secret|password|passwd|sig|signature|key)=)([^&\s#]+)/gi;

export function hasSensitiveContent(text: string): boolean {
  if (text.length < 10) return false;
  PEM_PRIVATE_KEY_RE.lastIndex = 0;
  JWT_RE.lastIndex = 0;
  BEARER_RE.lastIndex = 0;
  AWS_ACCESS_KEY_RE.lastIndex = 0;
  PROVIDER_KEY_RE.lastIndex = 0;
  if (
    PEM_PRIVATE_KEY_RE.test(text) ||
    JWT_RE.test(text) ||
    BEARER_RE.test(text) ||
    AWS_ACCESS_KEY_RE.test(text) ||
    PROVIDER_KEY_RE.test(text)
  ) {
    return true;
  }
  ENV_SECRET_ASSIGN_RE.lastIndex = 0;
  return ENV_SECRET_ASSIGN_RE.test(text);
}

export function sanitizePromptOrLog(
  input: string,
  options: SanitizeOptions = DEFAULT_SANITIZE_OPTIONS,
): SanitizeResult {
  if (!input) {
    return { sanitized: "", totalRedactions: 0, countsByKind: {}, entries: [] };
  }

  const seen = new Map<string, string>();
  const counts: Record<string, number> = {};
  const entries: RedactionEntry[] = [];

  const register = (kind: string, original: string): string => {
    const existing = seen.get(`${kind}:${original}`);
    if (existing) return existing;
    const nextCount = (counts[kind] ?? 0) + 1;
    counts[kind] = nextCount;
    const placeholder = `<${kind}_${nextCount}>`;
    seen.set(`${kind}:${original}`, placeholder);
    entries.push({ placeholder, kind, original });
    return placeholder;
  };

  let output = input;

  if (options.secrets) {
    output = output.replace(PEM_PRIVATE_KEY_RE, (match) =>
      register("PRIVATE_KEY", match),
    );
    output = output.replace(AWS_ACCESS_KEY_RE, (match) =>
      register("AWS_KEY", match),
    );
    output = output.replace(PROVIDER_KEY_RE, (match) =>
      register("API_KEY", match),
    );
  }

  if (options.tokens) {
    output = output.replace(JWT_RE, (match) => register("JWT", match));
    output = output.replace(
      BEARER_RE,
      (_match, prefix: string, secret: string) =>
        `${prefix}${register("BEARER", secret)}`,
    );
  }

  if (options.queryParams) {
    output = output.replace(
      SECRET_QUERY_PARAM_RE,
      (_match, prefix: string, secret: string) => {
        if (/^<[A-Z0-9_]+>$/.test(secret)) return `${prefix}${secret}`;
        return `${prefix}${register("PARAM_SECRET", secret)}`;
      },
    );
  }

  if (options.secrets) {
    output = output.replace(
      ENV_SECRET_ASSIGN_RE,
      (_match, prefix: string, secret: string, suffix: string) => {
        if (/^<[A-Z0-9_]+>$/.test(secret)) return `${prefix}${secret}${suffix}`;
        return `${prefix}${register("SECRET", secret)}${suffix}`;
      },
    );
  }

  if (options.emails) {
    output = output.replace(EMAIL_RE, (match) => register("EMAIL", match));
  }

  if (options.ips) {
    output = output.replace(IPV4_RE, (match) => register("IPV4", match));
  }

  return {
    sanitized: output,
    totalRedactions: entries.length,
    countsByKind: counts,
    entries,
  };
}

export function restoreSanitizedText(
  sanitized: string,
  entries: readonly RedactionEntry[],
): string {
  let restored = sanitized;
  for (const entry of entries) {
    restored = restored.replaceAll(entry.placeholder, entry.original);
  }
  return restored;
}
