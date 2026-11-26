import { defineRouting } from "next-intl/routing";

export const LOCALE_COOKIE = {
  name: "NEXT_LOCALE",
  path: "/",
  sameSite: "lax",
} as const;

export const routing = defineRouting({
  locales: [
    "en",
    "id",
    "ru",
    "es",
    "ja",
    "ko",
    "zh-hant",
    "zh-hans",
    "de",
    "fr",
    "hi",
    "pt",
    "vi",
  ],
  defaultLocale: "en",
  localePrefix: "as-needed",
  localeCookie: LOCALE_COOKIE,
  // The URL is the only source of truth for the rendered language. Detection
  // from `Accept-Language`/the locale cookie is deliberately off: Google
  // may crawl without sending `Accept-Language`, while browsers and other
  // clients can send it. Leaving detection on made the unprefixed English URLs that the sitemap
  // and `hreflang="en"` advertise answer 307 to a locale prefix for those
  // clients, so a canonical URL could be reported as "Page with redirect" and
  // the `en` alternate could resolve to another language. Google's guidance for
  // locale-adaptive pages is to use separate locale URLs plus hreflang
  // annotations instead of redirecting on the perceived language, so explicit
  // prefixes stay the only way to request a locale. The cookie is still written
  // (see `syncCookie` in next-intl and `locale-document-navigation.ts`) and is
  // still read by the global-error fallback; it simply no longer rewrites
  // canonical URLs.
  localeDetection: false,
  // Page metadata is the sole hreflang source. Disabling response-header
  // alternates prevents invalid locale variants from leaking onto 404/noindex
  // responses while keeping canonical pages fully linked in HTML.
  alternateLinks: false,
});

export type AppLocale = (typeof routing.locales)[number];

export const htmlLanguageByLocale: Readonly<Record<AppLocale, string>> = {
  en: "en",
  id: "id",
  ru: "ru",
  es: "es",
  ja: "ja",
  ko: "ko",
  "zh-hant": "zh-Hant",
  "zh-hans": "zh-Hans",
  de: "de",
  fr: "fr",
  hi: "hi",
  pt: "pt-BR",
  vi: "vi",
};
