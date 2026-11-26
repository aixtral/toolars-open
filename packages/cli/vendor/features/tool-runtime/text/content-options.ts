export const CONTENT_LOCALES = [
  "en-US",
  "en-GB",
  "fr-FR",
  "de-DE",
  "es-ES",
  "it-IT",
  "pt-BR",
  "pt-PT",
  "nl-NL",
  "zh-CN",
  "zh-TW",
  "ru-RU",
  "ja-JP",
  "ko-KR",
  "ar-SA",
  "sv-SE",
  "tr-TR",
  "he-IL",
  "el-GR",
  "pl-PL",
  "fi-FI",
  "da-DK",
  "cs-CZ",
  "hu-HU",
  "ro-RO",
  "sk-SK",
  "sl-SI",
  "bg-BG",
  "hr-HR",
  "sr-RS",
  "hi-IN",
  "th-TH",
  "ms-MY",
  "fil-PH",
  "id-ID",
  "vi-VN",
  "",
] as const;
export type WhitespaceOptions = Readonly<{
  trimLines?: boolean;
  collapseSpaces?: boolean;
  removeBlankLines?: boolean;
  removeTabs?: boolean;
  removeLineBreaks?: boolean;
  removeAll?: boolean;
}>;
export type SlugOptions = Readonly<{
  removeStopWords?: boolean;
  removeNumbers?: boolean;
  separator?: "-" | "_" | ".";
  letterCase?: "lower" | "upper" | "preserve";
  removeDiacritics?: boolean;
  preserveUnicode?: boolean;
}>;
export const ENGLISH_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "that",
  "the",
  "to",
  "was",
  "were",
  "with",
]);
