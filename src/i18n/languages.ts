export interface LanguageOption {
  code: string;
  name: string;
  englishName: string;
  shortLabel: string;
  dir: 'ltr' | 'rtl';
  popular?: boolean;
}

const RTL_CODES = new Set([
  'ar', 'he', 'iw', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv', 'ckb', 'ku',
]);

export function isRtlLanguage(code: string): boolean {
  const base = code.toLowerCase().split('-')[0];
  return RTL_CODES.has(code.toLowerCase()) || RTL_CODES.has(base);
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'th', name: 'ไทย', englishName: 'Thai', shortLabel: 'TH', dir: 'ltr', popular: true },
  { code: 'en', name: 'English', englishName: 'English', shortLabel: 'EN', dir: 'ltr', popular: true },
  { code: 'zh-CN', name: '简体中文', englishName: 'Chinese (Simplified)', shortLabel: '中文', dir: 'ltr', popular: true },
  { code: 'zh-TW', name: '繁體中文', englishName: 'Chinese (Traditional)', shortLabel: '繁中', dir: 'ltr', popular: true },
  { code: 'ja', name: '日本語', englishName: 'Japanese', shortLabel: 'JA', dir: 'ltr', popular: true },
  { code: 'ko', name: '한국어', englishName: 'Korean', shortLabel: 'KO', dir: 'ltr', popular: true },
  { code: 'vi', name: 'Tiếng Việt', englishName: 'Vietnamese', shortLabel: 'VI', dir: 'ltr', popular: true },
  { code: 'id', name: 'Bahasa Indonesia', englishName: 'Indonesian', shortLabel: 'ID', dir: 'ltr', popular: true },
  { code: 'ms', name: 'Bahasa Melayu', englishName: 'Malay', shortLabel: 'MS', dir: 'ltr' },
  { code: 'lo', name: 'ລາວ', englishName: 'Lao', shortLabel: 'LO', dir: 'ltr' },
  { code: 'km', name: 'ខ្មែរ', englishName: 'Khmer', shortLabel: 'KM', dir: 'ltr' },
  { code: 'my', name: 'မြန်မာ', englishName: 'Burmese (Myanmar)', shortLabel: 'MY', dir: 'ltr' },
  { code: 'tl', name: 'Tagalog / Filipino', englishName: 'Filipino', shortLabel: 'TL', dir: 'ltr' },
  { code: 'es', name: 'Español', englishName: 'Spanish', shortLabel: 'ES', dir: 'ltr', popular: true },
  { code: 'fr', name: 'Français', englishName: 'French', shortLabel: 'FR', dir: 'ltr', popular: true },
  { code: 'de', name: 'Deutsch', englishName: 'German', shortLabel: 'DE', dir: 'ltr', popular: true },
  { code: 'pt', name: 'Português', englishName: 'Portuguese', shortLabel: 'PT', dir: 'ltr', popular: true },
  { code: 'it', name: 'Italiano', englishName: 'Italian', shortLabel: 'IT', dir: 'ltr' },
  { code: 'nl', name: 'Nederlands', englishName: 'Dutch', shortLabel: 'NL', dir: 'ltr' },
  { code: 'ru', name: 'Русский', englishName: 'Russian', shortLabel: 'RU', dir: 'ltr', popular: true },
  { code: 'uk', name: 'Українська', englishName: 'Ukrainian', shortLabel: 'UK', dir: 'ltr' },
  { code: 'pl', name: 'Polski', englishName: 'Polish', shortLabel: 'PL', dir: 'ltr' },
  { code: 'ar', name: 'العربية', englishName: 'Arabic', shortLabel: 'AR', dir: 'rtl', popular: true },
  { code: 'he', name: 'עברית', englishName: 'Hebrew', shortLabel: 'HE', dir: 'rtl' },
  { code: 'fa', name: 'فارسی', englishName: 'Persian', shortLabel: 'FA', dir: 'rtl' },
  { code: 'ur', name: 'اردو', englishName: 'Urdu', shortLabel: 'UR', dir: 'rtl' },
  { code: 'hi', name: 'हिन्दी', englishName: 'Hindi', shortLabel: 'HI', dir: 'ltr', popular: true },
  { code: 'bn', name: 'বাংলা', englishName: 'Bengali', shortLabel: 'BN', dir: 'ltr' },
  { code: 'ta', name: 'தமிழ்', englishName: 'Tamil', shortLabel: 'TA', dir: 'ltr' },
  { code: 'te', name: 'తెలుగు', englishName: 'Telugu', shortLabel: 'TE', dir: 'ltr' },
  { code: 'mr', name: 'मराठी', englishName: 'Marathi', shortLabel: 'MR', dir: 'ltr' },
  { code: 'gu', name: 'ગુજરાતી', englishName: 'Gujarati', shortLabel: 'GU', dir: 'ltr' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', shortLabel: 'PA', dir: 'ltr' },
  { code: 'kn', name: 'ಕನ್ನಡ', englishName: 'Kannada', shortLabel: 'KN', dir: 'ltr' },
  { code: 'ml', name: 'മലയാളം', englishName: 'Malayalam', shortLabel: 'ML', dir: 'ltr' },
  { code: 'ne', name: 'नेपाली', englishName: 'Nepali', shortLabel: 'NE', dir: 'ltr' },
  { code: 'si', name: 'සිංහල', englishName: 'Sinhala', shortLabel: 'SI', dir: 'ltr' },
  { code: 'tr', name: 'Türkçe', englishName: 'Turkish', shortLabel: 'TR', dir: 'ltr' },
  { code: 'sv', name: 'Svenska', englishName: 'Swedish', shortLabel: 'SV', dir: 'ltr' },
  { code: 'no', name: 'Norsk', englishName: 'Norwegian', shortLabel: 'NO', dir: 'ltr' },
  { code: 'da', name: 'Dansk', englishName: 'Danish', shortLabel: 'DA', dir: 'ltr' },
  { code: 'fi', name: 'Suomi', englishName: 'Finnish', shortLabel: 'FI', dir: 'ltr' },
  { code: 'is', name: 'Íslenska', englishName: 'Icelandic', shortLabel: 'IS', dir: 'ltr' },
  { code: 'cs', name: 'Čeština', englishName: 'Czech', shortLabel: 'CS', dir: 'ltr' },
  { code: 'sk', name: 'Slovenčina', englishName: 'Slovak', shortLabel: 'SK', dir: 'ltr' },
  { code: 'hu', name: 'Magyar', englishName: 'Hungarian', shortLabel: 'HU', dir: 'ltr' },
  { code: 'ro', name: 'Română', englishName: 'Romanian', shortLabel: 'RO', dir: 'ltr' },
  { code: 'bg', name: 'Български', englishName: 'Bulgarian', shortLabel: 'BG', dir: 'ltr' },
  { code: 'el', name: 'Ελληνικά', englishName: 'Greek', shortLabel: 'EL', dir: 'ltr' },
  { code: 'hr', name: 'Hrvatski', englishName: 'Croatian', shortLabel: 'HR', dir: 'ltr' },
  { code: 'sr', name: 'Српски', englishName: 'Serbian', shortLabel: 'SR', dir: 'ltr' },
  { code: 'sl', name: 'Slovenščina', englishName: 'Slovenian', shortLabel: 'SL', dir: 'ltr' },
  { code: 'et', name: 'Eesti', englishName: 'Estonian', shortLabel: 'ET', dir: 'ltr' },
  { code: 'lv', name: 'Latviešu', englishName: 'Latvian', shortLabel: 'LV', dir: 'ltr' },
  { code: 'lt', name: 'Lietuvių', englishName: 'Lithuanian', shortLabel: 'LT', dir: 'ltr' },
  { code: 'ca', name: 'Català', englishName: 'Catalan', shortLabel: 'CA', dir: 'ltr' },
  { code: 'eu', name: 'Euskara', englishName: 'Basque', shortLabel: 'EU', dir: 'ltr' },
  { code: 'gl', name: 'Galego', englishName: 'Galician', shortLabel: 'GL', dir: 'ltr' },
  { code: 'cy', name: 'Cymraeg', englishName: 'Welsh', shortLabel: 'CY', dir: 'ltr' },
  { code: 'ga', name: 'Gaeilge', englishName: 'Irish', shortLabel: 'GA', dir: 'ltr' },
  { code: 'sq', name: 'Shqip', englishName: 'Albanian', shortLabel: 'SQ', dir: 'ltr' },
  { code: 'mk', name: 'Македонски', englishName: 'Macedonian', shortLabel: 'MK', dir: 'ltr' },
  { code: 'ka', name: 'ქართული', englishName: 'Georgian', shortLabel: 'KA', dir: 'ltr' },
  { code: 'hy', name: 'Հայերեն', englishName: 'Armenian', shortLabel: 'HY', dir: 'ltr' },
  { code: 'az', name: 'Azərbaycan', englishName: 'Azerbaijani', shortLabel: 'AZ', dir: 'ltr' },
  { code: 'kk', name: 'Қазақша', englishName: 'Kazakh', shortLabel: 'KK', dir: 'ltr' },
  { code: 'uz', name: 'Oʻzbek', englishName: 'Uzbek', shortLabel: 'UZ', dir: 'ltr' },
  { code: 'mn', name: 'Монгол', englishName: 'Mongolian', shortLabel: 'MN', dir: 'ltr' },
  { code: 'sw', name: 'Kiswahili', englishName: 'Swahili', shortLabel: 'SW', dir: 'ltr' },
  { code: 'am', name: 'አማርኛ', englishName: 'Amharic', shortLabel: 'AM', dir: 'ltr' },
  { code: 'af', name: 'Afrikaans', englishName: 'Afrikaans', shortLabel: 'AF', dir: 'ltr' },
  { code: 'zu', name: 'isiZulu', englishName: 'Zulu', shortLabel: 'ZU', dir: 'ltr' },
  { code: 'ha', name: 'Hausa', englishName: 'Hausa', shortLabel: 'HA', dir: 'ltr' },
  { code: 'yo', name: 'Yorùbá', englishName: 'Yoruba', shortLabel: 'YO', dir: 'ltr' },
  { code: 'ig', name: 'Igbo', englishName: 'Igbo', shortLabel: 'IG', dir: 'ltr' },
  { code: 'so', name: 'Soomaali', englishName: 'Somali', shortLabel: 'SO', dir: 'ltr' },
  { code: 'mg', name: 'Malagasy', englishName: 'Malagasy', shortLabel: 'MG', dir: 'ltr' },
  { code: 'mt', name: 'Malti', englishName: 'Maltese', shortLabel: 'MT', dir: 'ltr' },
  { code: 'eo', name: 'Esperanto', englishName: 'Esperanto', shortLabel: 'EO', dir: 'ltr' },
  { code: 'la', name: 'Latina', englishName: 'Latin', shortLabel: 'LA', dir: 'ltr' },
  { code: 'ceb', name: 'Cebuano', englishName: 'Cebuano', shortLabel: 'CEB', dir: 'ltr' },
  { code: 'haw', name: 'ʻŌlelo Hawaiʻi', englishName: 'Hawaiian', shortLabel: 'HAW', dir: 'ltr' },
  { code: 'mi', name: 'Māori', englishName: 'Māori', shortLabel: 'MI', dir: 'ltr' },
];

export function normalizeLanguageCode(raw: string): string {
  const cleaned = raw.trim().replace(/_/g, '-');
  if (!cleaned) return 'th';

  const exact = SUPPORTED_LANGUAGES.find(
    (l) =>
      l.code.toLowerCase() === cleaned.toLowerCase() ||
      l.englishName.toLowerCase() === cleaned.toLowerCase() ||
      l.name.toLowerCase() === cleaned.toLowerCase()
  );
  if (exact) return exact.code;

  const base = cleaned.split('-')[0].toLowerCase();
  if (cleaned.toLowerCase() === 'zh') return 'zh-CN';
  const byBase = SUPPORTED_LANGUAGES.find((l) => l.code.toLowerCase() === base);
  if (byBase && !cleaned.includes('-')) return byBase.code;

  return cleaned;
}

export function getLanguageMeta(code: string): LanguageOption {
  const normalized = normalizeLanguageCode(code);
  const found = SUPPORTED_LANGUAGES.find(
    (l) => l.code.toLowerCase() === normalized.toLowerCase()
  );
  if (found) return found;

  let englishName = normalized;
  let nativeName = normalized;
  try {
    const enDisplay = new Intl.DisplayNames(['en'], { type: 'language' });
    englishName = enDisplay.of(normalized) || normalized;
  } catch {
    // Ignore Intl errors for custom tags
  }
  try {
    const selfDisplay = new Intl.DisplayNames([normalized], { type: 'language' });
    nativeName = selfDisplay.of(normalized) || englishName;
  } catch {
    nativeName = englishName;
  }

  return {
    code: normalized,
    name: nativeName,
    englishName,
    shortLabel: normalized.split('-')[0].slice(0, 3).toUpperCase(),
    dir: isRtlLanguage(normalized) ? 'rtl' : 'ltr',
  };
}

export function isValidCustomLanguageCode(raw: string): boolean {
  const trimmed = raw.trim();
  return /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(trimmed);
}
